import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Loader2, LogOut } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { COMPANY_KEYS } from '@/hooks/react-query/company'
import { getCompaniesAPI } from '@/lib/services/companyService'
import { switchToCrmAPI } from '@/lib/services/authService'
import { getApiErrorMessage } from '@/lib/api/axios'
import { cn } from '@/lib/utils'
import { getCrmFrontendUrl } from '@/utils/crmUrl'
import { getDepartmentManagerDefaultRoute, getDepartmentManagerType } from '@/utils/departmentManager'
import { notifyError } from '@/utils/toast'

const GLASS_CARD_CLASSES =
  'bg-white/65 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.08)] transition-all duration-300'

export default function PlatformSelectPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, logout } = useAuth()
  const [isOpeningCrm, setIsOpeningCrm] = useState(false)
  const [isOpeningActive, setIsOpeningActive] = useState(false)

  const isCrmEnabled = Boolean(user?.platformAccess?.crmEnabled)
  const isDualAdmin = Boolean(user?.platformAccess?.isDualAdmin || user?.platformAccess?.canSwitchPlatform)
  const isBusy = isOpeningActive || isOpeningCrm

  useEffect(() => {
    if (!user) return
    if (!isCrmEnabled || !isDualAdmin) {
      const managerType = getDepartmentManagerType(user)
      navigate(managerType ? getDepartmentManagerDefaultRoute(managerType) : '/dashboard', { replace: true })
    }
  }, [user, isCrmEnabled, isDualAdmin, navigate])

  if (!user || !isCrmEnabled || !isDualAdmin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Redirecting...</p>
        </div>
      </div>
    )
  }

  const handleOpenActive = async () => {
    if (isBusy) return
    setIsOpeningActive(true)
    try {
      const companies = await queryClient.fetchQuery({
        queryKey: COMPANY_KEYS.all,
        queryFn: getCompaniesAPI,
        staleTime: 30_000,
      })
      if (Array.isArray(companies) && companies.length === 0) {
        navigate('/setup')
        return
      }
    } catch {
      // Fallback to dashboard if setup check fails
    } finally {
      setIsOpeningActive(false)
    }

    const managerType = getDepartmentManagerType(user)
    navigate(managerType ? getDepartmentManagerDefaultRoute(managerType) : '/dashboard')
  }

  const handleOpenCrm = async () => {
    if (isBusy) return
    setIsOpeningCrm(true)
    try {
      const res = await switchToCrmAPI()
      const redirectUrl = getCrmFrontendUrl(res.redirectUrl)
      if (!redirectUrl) {
        notifyError('Rely CRM unavailable', 'CRM URL is not configured.')
        return
      }
      window.location.href = redirectUrl
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, 'Could not open Rely CRM right now.')
      notifyError('Switch Failed', msg)
    } finally {
      setIsOpeningCrm(false)
    }
  }

  return (
    <div className="relative flex min-h-screen min-h-[100dvh] w-full flex-col items-center justify-center overflow-x-hidden overflow-y-auto bg-[#c4c6c9] p-4 font-sans text-slate-800">
      {/* Top Left Brand Logo */}
      <div className="absolute top-0 left-0 h-16 px-3 md:px-6 z-20 flex items-center gap-2 md:gap-3">
        <img
          src="/Logo.png"
          alt="Rely Logo"
          className="h-10 md:h-12 w-auto flex-shrink-0 object-contain drop-shadow-sm"
        />
        <div className="flex flex-col justify-center">
          <span className="text-lg md:text-xl font-semibold text-gray-900 tracking-wide leading-none">RelyWorks</span>
          <span className="text-[10px] sm:text-[11px] md:text-xs font-semibold text-slate-600 tracking-normal mt-0.5 sm:mt-1 leading-tight">
            The Operating System of Care
          </span>
        </div>
      </div>

      {/* Top Right Sign Out */}
      <div className="absolute top-3 right-3 md:right-6 z-20">
        <Button
          variant="ghost"
          type="button"
          onClick={logout}
          disabled={isBusy}
          className="flex items-center gap-2 rounded-xl border border-white/60 bg-white/60 px-3.5 py-2 text-xs font-semibold text-slate-700 backdrop-blur-md hover:bg-white/80 hover:text-slate-900 cursor-pointer shadow-xs"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </Button>
      </div>

      {/* Soft Ambient Glows */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 size-[34rem] rounded-full bg-[#005390]/20 blur-3xl" />
        <div className="absolute -right-40 -bottom-40 size-[38rem] rounded-full bg-white/50 blur-3xl" />
        <div className="absolute top-1/3 left-1/2 size-[22rem] rounded-full bg-[#71849a]/25 blur-3xl" />
      </div>

      {/* Centered Content */}
      <div className="relative z-10 flex w-full flex-col justify-center items-center px-2 py-16 sm:px-6 sm:py-8">
        {/* Main RELY Card */}
        <div className="relative z-10 w-full max-w-[460px] lg:max-w-[500px] rounded-2xl sm:rounded-3xl bg-[#d7d9dc]/90 backdrop-blur-xl border border-white/60 shadow-[0_20px_60px_rgba(0,0,0,0.12)] p-5 sm:p-6 lg:p-7 my-auto">
          {/* Card Highlight */}
          <div className="absolute inset-0 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-white/20 to-white/5 pointer-events-none" />

          {/* Content */}
          <div className="relative z-10 w-full flex flex-col items-center justify-center space-y-3.5 sm:space-y-4">
            {/* Brand Section */}
            <div className="flex flex-col items-center space-y-1 sm:space-y-1.5">
              <div className="p-1.5 sm:p-2 rounded-xl mb-0.5">
                <img
                  src="/Logo.png"
                  alt="RelyWorks"
                  className="h-10 sm:h-12 md:h-14 w-auto object-contain drop-shadow-sm"
                />
              </div>

              <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-wider text-gray-800">RelyWorks</h1>

              <p className="text-black/80 text-xs sm:text-sm text-center">
                A one stop solution for all your community needs.
              </p>
            </div>

            <div>
              <h2 className="text-[#FF5E00] font-semibold text-xs sm:text-sm md:text-base text-center tracking-wide">
                Choose Your Destination
              </h2>
            </div>

            {/* Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 w-full">
              {/* Rely CRM */}
              <button
                type="button"
                onClick={handleOpenCrm}
                disabled={isBusy}
                className={cn(
                  GLASS_CARD_CLASSES,
                  'group hover:scale-[1.02] active:scale-[0.98] p-3.5 sm:p-4 rounded-xl sm:rounded-2xl shadow-md hover:shadow-lg border border-white/50 hover:border-blue-300/50 relative overflow-hidden w-full cursor-pointer text-left disabled:opacity-70 disabled:pointer-events-none',
                )}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-blue-500/0 to-indigo-600/0 group-hover:from-blue-500/5 group-hover:to-indigo-600/5 transition-all duration-300" />

                <div className="relative flex flex-col items-center text-center space-y-2 sm:space-y-2.5">
                  <div className="h-7 w-7 sm:h-8 sm:w-8 flex items-center justify-center transform group-hover:scale-110 transition-all duration-300">
                    <img src="/CRMLogo.svg" alt="Rely CRM" className="h-full w-full object-contain drop-shadow-md" />
                  </div>

                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-gray-800 mb-0.5">Rely CRM</h2>

                    <p className="text-gray-500 text-[11px] sm:text-xs leading-tight">
                      <span className="block">Customer Relationship</span>
                      <span className="block">Management</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1 sm:gap-1.5 text-[#002C7D] font-semibold text-xs group-hover:gap-2 transition-all duration-300">
                    <span>{isOpeningCrm ? 'Redirecting...' : 'Go to CRM'}</span>
                    {isOpeningCrm ? (
                      <Loader2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 animate-spin" />
                    ) : (
                      <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    )}
                  </div>
                </div>
              </button>

              {/* Rely Active */}
              <button
                type="button"
                onClick={handleOpenActive}
                disabled={isBusy}
                className={cn(
                  GLASS_CARD_CLASSES,
                  'group hover:scale-[1.02] active:scale-[0.98] p-3.5 sm:p-4 rounded-xl sm:rounded-2xl shadow-md hover:shadow-lg border border-white/50 hover:border-purple-300/50 relative overflow-hidden w-full cursor-pointer text-left disabled:opacity-70 disabled:pointer-events-none',
                )}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-purple-500/0 to-pink-600/0 group-hover:from-purple-500/5 group-hover:to-pink-600/5 transition-all duration-300" />

                <div className="relative flex flex-col items-center text-center space-y-2 sm:space-y-2.5">
                  <div className="h-7 w-7 sm:h-8 sm:w-8 flex items-center justify-center transform group-hover:scale-110 transition-all duration-300">
                    <img src="/R_Logo.svg" alt="Rely Active" className="h-full w-full object-contain drop-shadow-md" />
                  </div>

                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-gray-800 mb-0.5">Rely Active</h2>

                    <p className="text-gray-500 text-[11px] sm:text-xs leading-tight">
                      <span className="block">Community Operations</span>
                      <span className="block">Platform</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1 sm:gap-1.5 text-[#002C7D] font-semibold text-xs group-hover:gap-2 transition-all duration-300">
                    <span>{isOpeningActive ? 'Opening...' : 'Go to Active'}</span>
                    {isOpeningActive ? (
                      <Loader2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 animate-spin" />
                    ) : (
                      <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    )}
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
