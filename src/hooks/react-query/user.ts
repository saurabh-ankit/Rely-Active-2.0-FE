import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createUserAPI,
  getCrmUserOptionsAPI,
  getEmployeeActivityRecordsAPI,
  getEmployeeActivitySummaryAPI,
  getEmployeeWorkLogAPI,
  getUserAccessiblePropertiesAPI,
  getUserByIdAPI,
  getUsersAPI,
  getUsersByRoleAPI,
  updateUserAPI,
  updateUserPropertiesAPI,
} from '@/lib/services/userService'
import type { CreateUserPayload, UpdateUserPayload } from '@/lib/types'
import type { EmployeeActivityParams } from '@/lib/types/employeeActivity'
import { useLocationStore } from '@/lib/stores/locationStore'
import { useUserStore } from '@/lib/stores/userStore'

export const USER_KEYS = {
  all: (locationId?: string | null, search?: string, includeSuperAdmins = false, limit?: number) =>
    [
      'users',
      locationId || 'all',
      search || '',
      includeSuperAdmins ? 'with-super-admins' : '',
      limit ?? 'all',
    ] as const,
  byId: (id?: string) => ['users', id] as const,
  accessibleProperties: ['users', 'accessible-properties'] as const,
  crmOptions: (excludeUserId?: string) => ['users', 'crm-options', excludeUserId || ''] as const,
  byRole: (roleCodes: string[], locationId?: string | null) => ['users', 'by-role', roleCodes, locationId] as const,
}

/** `limit` returns only the first N matches (newest first); search on the server to reach the rest. */
export const useUsersQuery = (
  search?: string,
  overrideLocationId?: string | null,
  includeSuperAdmins = false,
  limit?: number,
) => {
  const storeLocationId = useLocationStore((state) => state.selectedLocationId)
  const locationId = overrideLocationId !== undefined ? overrideLocationId : storeLocationId
  return useQuery({
    queryKey: USER_KEYS.all(locationId, search, includeSuperAdmins, limit),
    queryFn: () => getUsersAPI(locationId, search, includeSuperAdmins, limit),
  })
}

/** Query only users with specific roles (e.g. Doctor, Nurse) */
export const useUsersByRoleQuery = (roleCodes: string[], locationId?: string | null, enabled = true) => {
  return useQuery({
    queryKey: USER_KEYS.byRole(roleCodes, locationId),
    queryFn: () => getUsersByRoleAPI(roleCodes, locationId),
    enabled: enabled && roleCodes.length > 0,
  })
}

export const useUserByIdQuery = (id?: string) => {
  return useQuery({
    queryKey: USER_KEYS.byId(id),
    queryFn: () => getUserByIdAPI(id!),
    enabled: !!id,
  })
}

/** CRM job categories + reporting managers, always live from Rely CRM (no local copy). */
export const useCrmUserOptionsQuery = (excludeUserId?: string, enabled = true) => {
  return useQuery({
    queryKey: USER_KEYS.crmOptions(excludeUserId),
    queryFn: () => getCrmUserOptionsAPI({ excludeUserId }),
    enabled,
    retry: 1,
  })
}

/**
 * Display names for the CRM job category codes stored on users (users.crmJobCategoryCode), looked up
 * from Rely CRM. Falls back to the code while loading or when the CRM is unreachable.
 */
export const useCrmJobCategoryName = (users: Array<{ isCrmUser?: boolean }> | undefined) => {
  const crmEnabled = useUserStore((state) => Boolean(state.user?.platformAccess?.crmEnabled))
  const enabled = crmEnabled && Boolean(users?.some((u) => u.isCrmUser))
  const { data } = useCrmUserOptionsQuery(undefined, enabled)
  return (code?: string | null): string | undefined => {
    if (!code) return undefined
    const upper = code.toUpperCase()
    if (upper === 'CRM_SALESADMIN') return 'Sales Admin'
    return data?.jobCategories.find((jc) => jc.code === upper)?.name || code
  }
}

/**
 * Names a CRM user's Reporting To (stored in Active as the manager's email) from Rely CRM's manager list.
 * Falls back to the email while loading or when the CRM is unreachable.
 */
export const useCrmReportingManagerName = (users: Array<{ isCrmUser?: boolean }> | undefined) => {
  const crmEnabled = useUserStore((state) => Boolean(state.user?.platformAccess?.crmEnabled))
  const enabled = crmEnabled && Boolean(users?.some((u) => u.isCrmUser))
  const { data } = useCrmUserOptionsQuery(undefined, enabled)
  return (email?: string | null): string | undefined => {
    if (!email) return undefined
    const key = email.trim().toLowerCase()
    return data?.reportingManagers.find((m) => m.email.toLowerCase() === key)?.fullName || email
  }
}

export const useEmployeeActivitySummary = (id: string | undefined, params: EmployeeActivityParams, enabled = true) => {
  return useQuery({
    queryKey: ['users', id, 'activity', 'summary', params] as const,
    queryFn: () => getEmployeeActivitySummaryAPI(id!, params),
    enabled: !!id && enabled,
    placeholderData: keepPreviousData,
  })
}

export const useEmployeeActivityRecords = (id: string | undefined, params: EmployeeActivityParams, enabled = true) => {
  return useQuery({
    queryKey: ['users', id, 'activity', 'records', params] as const,
    queryFn: () => getEmployeeActivityRecordsAPI(id!, params),
    enabled: !!id && enabled,
    placeholderData: keepPreviousData,
  })
}

export const useEmployeeWorkLog = (id: string | undefined, params: Omit<EmployeeActivityParams, 'page'>) => {
  return useInfiniteQuery({
    queryKey: ['users', id, 'activity', 'work-log', params] as const,
    queryFn: ({ pageParam }) => getEmployeeWorkLogAPI(id!, { ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pagination.hasMore ? last.pagination.page + 1 : undefined),
    enabled: !!id,
  })
}

export const useCreateUserMutation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateUserPayload) => createUserAPI(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })
}

export const useUpdateUserMutation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateUserPayload }) => updateUserAPI(id, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      queryClient.invalidateQueries({ queryKey: USER_KEYS.byId(variables.id) })
    },
  })
}

export const useUpdateUserPropertiesMutation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, propertyIds }: { userId: string; propertyIds: string[] }) =>
      updateUserPropertiesAPI(userId, propertyIds),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      queryClient.invalidateQueries({ queryKey: USER_KEYS.byId(variables.userId) })
    },
  })
}

export const useUserAccessiblePropertiesQuery = () => {
  return useQuery({
    queryKey: USER_KEYS.accessibleProperties,
    queryFn: getUserAccessiblePropertiesAPI,
  })
}
