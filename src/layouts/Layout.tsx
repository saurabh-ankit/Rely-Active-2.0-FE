import { useLayoutEffect, useRef, useState, Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import SetupStatusGuard from '@/components/common/SetupStatusGuard'
import PageLoader from '@/components/shared/PageLoader'
import PageTransition from '@/components/common/PageTransition'
import { useAuth } from '@/hooks/useAuth'
import { useLocationContext } from '@/hooks/useLocation'
import { getDepartmentManagerType } from '@/utils/departmentManager'
import { Button } from '@/components/ui/button'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { MedicalEmergencyAlert } from '@/components/medical/MedicalEmergencyAlert'

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)

  // Every page opens at the top. Only a new path counts: a query change (tab, filter, view) keeps the scroll.
  useLayoutEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])
  const { isSuperAdmin, logout } = useAuth()
  const { selectedLocationId, locationPermissions, isLoadingLocations, isLoadingPermissions, setShowLocationModal } =
    useLocationContext()

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen)
  }

  const closeSidebar = () => {
    setSidebarOpen(false)
  }

  const { user } = useAuth()
  const managerType = getDepartmentManagerType(user)
  const isDeptManager = Boolean(managerType)
  const isAdminRole =
    isSuperAdmin ||
    user?.roles?.includes('ADMIN') ||
    user?.roles?.includes('SUPER_ADMIN') ||
    (user as unknown as Record<string, unknown>)?.role === 'ADMIN'

  // If user is regular employee/staff with a selected location, but permissions array is empty (no modules assigned), show full white screen
  const hasNoModulesAssigned =
    !isAdminRole &&
    !isDeptManager &&
    selectedLocationId &&
    !isLoadingLocations &&
    !isLoadingPermissions &&
    locationPermissions.length === 0

  if (hasNoModulesAssigned) {
    return (
      <div className="min-h-screen w-full bg-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-3xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4 border border-amber-200 shadow-sm">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold text-gray-900 mb-2">No Modules Assigned</h1>
        <p className="text-xs font-semibold text-gray-500 max-w-sm mb-6 leading-relaxed">
          There is NO module assigned to you. Please contact Super Admin.
        </p>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowLocationModal(true)}
            className="rounded-xl border-gray-200 bg-white text-gray-700 text-xs font-bold hover:bg-gray-50 shadow-xs cursor-pointer"
          >
            Switch Location
          </Button>
          <Button
            type="button"
            onClick={logout}
            className="rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 shadow-md shadow-blue-200 cursor-pointer"
          >
            Sign Out
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[radial-gradient(ellipse_at_bottom_right,#F6EEF2_0%,transparent_45%),linear-gradient(135deg,#EEF1F8_0%,#ECEEF6_55%,#F1EEF5_100%)] font-sans text-slate-800">
      <Header onMenuClick={toggleSidebar} showMenuButton={true} />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar isOpen={sidebarOpen} onClose={closeSidebar} />

        <main
          ref={mainRef}
          data-scroll-container
          className="min-h-0 min-w-0 flex-1 bg-white/30 rounded-lg shadow-[2px_3px_6px_0px_rgba(0,0,0,0.06),inset_1px_1px_2px_0px_#FFFFFF] backdrop-blur-[10px] overflow-x-hidden overflow-y-auto m-1 md:m-2 lg:m-3 scroll-smooth"
        >
          <div className="w-full min-h-full flex flex-col p-2 md:p-3 lg:p-6">
            <MedicalEmergencyAlert />
            <SetupStatusGuard>
              <Suspense fallback={<PageLoader />}>
                <PageTransition>
                  <Outlet />
                </PageTransition>
              </Suspense>
            </SetupStatusGuard>
          </div>
        </main>
      </div>
    </div>
  )
}
