import { useCallback, useEffect, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { exchangeSwitchTokenAPI, getMeAPI, loginAPI } from '@/lib/services/authService'
import { unregisterWebPushTokenSafe } from '@/lib/services/webPushService'
import { useUserStore } from '@/lib/stores/userStore'
import { useLocationStore } from '@/lib/stores/locationStore'
import { useAuthStore } from '@/lib/stores/auth-store'
import { useTicketStore } from '@/lib/stores/ticketStore'
import { clearLocationFetchCache } from '@/hooks/useLocation'
import { clearAppSession } from '@/lib/utils/session'
import type { LoginPayload, UserAuthData } from '@/lib/types'

const LOGOUT_UNREGISTER_TIMEOUT_MS = 1500

export const useAuth = () => {
  const { token, user, isLoading, setAuth, setUser, setToken, setIsLoading } = useUserStore()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (token && !user) {
      setIsLoading(true)
      getMeAPI(token)
        .then((userData) => {
          setUser(userData)
        })
        .catch(() => {
          clearAppSession({ redirectToLogin: true })
        })
        .finally(() => {
          setIsLoading(false)
        })
    } else {
      if (isLoading) {
        setIsLoading(false)
      }
    }
  }, [token, user, setUser, isLoading, setIsLoading])

  const resetClientCachesForNewSession = useCallback(() => {
    queryClient.clear()
    clearLocationFetchCache()
    useLocationStore.getState().resetLocationState()
    useTicketStore.getState().clearViewedTickets()
  }, [queryClient])

  const applyAuthResult = (res: Awaited<ReturnType<typeof loginAPI>>): UserAuthData => {
    const targetPlatform = res.platformAccess?.targetPlatform
    resetClientCachesForNewSession()
    // CRM-only users redirect straight to CRM via switchCode without persisting an Active session
    if (targetPlatform === 'CRM') {
      clearAppSession({ redirectToLogin: false })
      return {
        ...res.user,
        platformAccess: res.platformAccess || res.user.platformAccess,
      }
    }
    if (res.token) {
      const userWithAccess: UserAuthData = {
        ...res.user,
        platformAccess: res.platformAccess || res.user.platformAccess,
      }
      setAuth(res.token, userWithAccess)
      useAuthStore.getState().signIn(res.token)
      return userWithAccess
    }
    return {
      ...res.user,
      platformAccess: res.platformAccess || res.user.platformAccess,
    }
  }

  const login = async (payload: LoginPayload): Promise<UserAuthData> => {
    setIsLoading(true)
    try {
      const res = await loginAPI(payload)
      return applyAuthResult(res)
    } finally {
      setIsLoading(false)
    }
  }

  const exchangeSwitchToken = async (code: string): Promise<UserAuthData> => {
    setIsLoading(true)
    try {
      const res = await exchangeSwitchTokenAPI({ code })
      return applyAuthResult(res)
    } finally {
      setIsLoading(false)
    }
  }

  const logout = useCallback(() => {
    // The redirect cancels requests in flight, so let the unregister finish first (but never hold
    // up logging out on a slow network)
    const unregistered = token ? unregisterWebPushTokenSafe(token) : Promise.resolve()
    const giveUp = new Promise<void>((resolve) => setTimeout(resolve, LOGOUT_UNREGISTER_TIMEOUT_MS))
    void Promise.race([unregistered, giveUp]).finally(() => clearAppSession({ redirectToLogin: true }))
  }, [token])

  const isSuperAdmin =
    Boolean(user?.isSuperAdmin) ||
    Boolean(user?.roles?.includes('SUPER_ADMIN')) ||
    user?.email === 'superadmin@rely.com' ||
    user?.username === 'superadmin'
  const roles = user?.roles ?? (isSuperAdmin ? ['SUPER_ADMIN'] : [])
  const permissions = useMemo(() => user?.permissions ?? [], [user?.permissions])

  const hasPermission = useCallback(
    (permissionCode: string): boolean => {
      if (!user) return false
      if (isSuperAdmin) return true
      return permissions.includes(permissionCode)
    },
    [user, isSuperAdmin, permissions],
  )

  const hasAnyPermission = useCallback(
    (permissionCodes: string[]): boolean => {
      if (!user) return false
      if (isSuperAdmin) return true
      return permissionCodes.some((code) => permissions.includes(code))
    },
    [user, isSuperAdmin, permissions],
  )

  return {
    user,
    token,
    isAuthenticated: Boolean(user && token),
    isLoading,
    isSuperAdmin,
    roles,
    permissions,
    login,
    exchangeSwitchToken,
    logout,
    hasPermission,
    hasAnyPermission,
    setUser,
    setToken,
  }
}
