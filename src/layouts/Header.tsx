import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeftRight, Building2, ChevronDown, LogOut, Menu, Settings, Shield, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { useLocationContext, type PropertyLocationItem } from '@/hooks/useLocation'
import { NotificationBell } from '@/components/notifications/NotificationBell'
import { CommandPalette } from '@/components/common/CommandPalette'
import { switchToCrmAPI } from '@/lib/services/authService'
import { getApiErrorMessage } from '@/lib/api/axios'
import { getCrmFrontendUrl } from '@/utils/crmUrl'
import { notifyError } from '@/utils/toast'

interface HeaderProps {
  onMenuClick?: () => void
  showMenuButton?: boolean
}

export const Header: React.FC<HeaderProps> = ({ onMenuClick, showMenuButton = true }) => {
  const location = useLocation()
  const { user, isSuperAdmin, logout } = useAuth()
  const { selectedLocationName, accessibleLocations, selectLocation } = useLocationContext()

  const [showLocationDropdown, setShowLocationDropdown] = useState(false)
  const [showProfileDropdown, setShowProfileDropdown] = useState(false)
  const [isSwitchingPlatform, setIsSwitchingPlatform] = useState(false)

  const locationDropdownRef = useRef<HTMLDivElement>(null)
  const profileDropdownRef = useRef<HTMLDivElement>(null)

  const [prevPath, setPrevPath] = useState(location.pathname + location.search)

  // Automatically close both dropdowns when navigating to another route/module
  if (prevPath !== location.pathname + location.search) {
    setPrevPath(location.pathname + location.search)
    setShowLocationDropdown(false)
    setShowProfileDropdown(false)
  }

  // Automatically close dropdowns when clicking anywhere outside on the screen
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const targetNode = event.target as Node
      if (locationDropdownRef.current && !locationDropdownRef.current.contains(targetNode)) {
        setShowLocationDropdown(false)
      }
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(targetNode)) {
        setShowProfileDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [])

  const profileFirstName = user?.profile?.firstName || user?.profile?.first_name || ''
  const profileLastName = user?.profile?.lastName || user?.profile?.last_name || ''
  const fullName = `${profileFirstName} ${profileLastName}`.trim() || user?.username || user?.email || 'Admin User'

  const userInitial = fullName.charAt(0).toUpperCase()
  const userPhoto = user?.profile?.photoUrl || user?.avatar_url || null
  // An Admin may have a name of their own (e.g. Facility Head).
  const roleTitle = isSuperAdmin
    ? 'Super Admin'
    : user?.scopes?.find((s) => s.roleCode === 'ADMIN' && s.roleLabel)?.roleLabel || 'Admin'

  const isCrmIntegrationEnabled = Boolean(user?.platformAccess?.crmEnabled)
  const canSwitchPlatform = Boolean(
    isCrmIntegrationEnabled && (user?.platformAccess?.canSwitchPlatform || user?.platformAccess?.isDualAdmin),
  )

  const handleSwitchToCrm = async () => {
    setIsSwitchingPlatform(true)
    try {
      const res = await switchToCrmAPI()
      const redirectUrl = getCrmFrontendUrl(res.redirectUrl)
      if (!redirectUrl) {
        notifyError('Rely CRM unavailable', 'CRM URL is not configured.')
        return
      }
      setShowProfileDropdown(false)
      window.location.href = redirectUrl
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, 'Failed to switch to Rely CRM.')
      notifyError('Switch Failed', msg)
    } finally {
      setIsSwitchingPlatform(false)
    }
  }

  const handleLogout = () => {
    setShowProfileDropdown(false)
    // Redirects to login itself, once this browser is unregistered from push
    logout()
  }

  return (
    <header className="sticky top-0 z-50 w-full bg-transparent backdrop-blur-lg">
      <div className="flex h-16 w-full items-center justify-between px-3 md:px-6">
        {/* Left side - Logo */}
        <div className="flex items-center gap-1 md:gap-3">
          {showMenuButton && (
            <Button variant="ghost" size="icon" className="md:hidden -ml-1" onClick={onMenuClick}>
              <Menu className="h-5 w-5 text-gray-700" />
              <span className="sr-only">Toggle menu</span>
            </Button>
          )}

          <Link to="/dashboard" className="flex items-center gap-2 md:gap-3">
            <img src="/R_Logo.svg" alt="Rely Logo" className="h-10 md:h-12 flex-shrink-0 object-contain" />
            <div className="flex flex-col items-start justify-center hidden md:flex gap-0.5">
              <span className="text-lg md:text-xl font-semibold text-gray-900 tracking-wide leading-none">R E L Y</span>
              <span className="text-xs md:text-sm font-medium text-gray-600 uppercase tracking-[0.2em] leading-none">
                Active
              </span>
            </div>
          </Link>
        </div>

        {/* Right side - Location + Notifications + User Avatar */}
        <div className="flex items-center gap-1.5 md:gap-4">
          {/* Location Dropdown */}
          <div className="relative" ref={locationDropdownRef}>
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                setShowLocationDropdown((prev) => !prev)
                setShowProfileDropdown(false)
              }}
              className="h-auto flex items-center gap-2 bg-white/20 backdrop-blur-sm border border-white/30 shadow-lg rounded-full px-4 py-1.5 text-xs font-semibold text-gray-800 transition-all hover:bg-white/30 cursor-pointer"
            >
              <Building2 className="h-3.5 w-3.5 text-[#005390]" />
              <span>{selectedLocationName || 'Select Property'}</span>
              <ChevronDown className="h-3.5 w-3.5 text-gray-500 opacity-80" />
            </Button>

            {showLocationDropdown && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-white/40 bg-white/95 p-2 shadow-2xl backdrop-blur-xl z-50">
                <div className="px-3 py-1.5 text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-[#005390]" />
                    Properties
                  </span>
                  {isSuperAdmin && <span className="text-[9px] text-[#005390] font-extrabold">GLOBAL</span>}
                </div>

                {accessibleLocations.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-gray-400">No properties available</div>
                ) : (
                  accessibleLocations.map((p: PropertyLocationItem) => (
                    <Button
                      key={p.id}
                      variant="ghost"
                      type="button"
                      onClick={() => {
                        selectLocation(p)
                        setShowLocationDropdown(false)
                      }}
                      className={`w-full text-left px-3 py-2 h-auto text-xs rounded-xl transition-colors cursor-pointer flex items-center justify-between gap-2 font-normal ${
                        selectedLocationName === p.property_name
                          ? 'bg-[#005390] font-semibold text-white shadow-sm hover:bg-[#005390] hover:text-white'
                          : 'hover:bg-[#005390]/10 hover:text-[#005390] text-gray-700'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Building2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            selectedLocationName === p.property_name ? 'text-white' : 'text-[#005390]'
                          }`}
                        />
                        <span className="truncate">{p.property_name}</span>
                      </div>
                      {selectedLocationName === p.property_name && <span className="text-[10px] shrink-0">✓</span>}
                    </Button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Ctrl/⌘+K search (no visible trigger): modules, residents, tickets */}
          <CommandPalette />

          <NotificationBell
            onOpen={() => {
              setShowLocationDropdown(false)
              setShowProfileDropdown(false)
            }}
          />

          {/* User Avatar */}
          <div className="relative" ref={profileDropdownRef}>
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                setShowProfileDropdown((prev) => !prev)
                setShowLocationDropdown(false)
              }}
              aria-label="User profile menu"
              className="relative h-10 w-10 rounded-full p-0 cursor-pointer overflow-hidden shadow-lg ring-4 ring-white/80 transition-transform hover:scale-105 hover:bg-transparent"
            >
              <div className="flex h-full w-full items-center justify-center bg-[#005390] text-white font-bold text-sm shadow-[#005390]/20">
                {userPhoto ? (
                  <img src={userPhoto} alt={fullName} className="w-full h-full object-cover" />
                ) : (
                  <span>{userInitial}</span>
                )}
              </div>
            </Button>

            {showProfileDropdown && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-white/40 bg-white/95 p-2 shadow-2xl backdrop-blur-xl z-50">
                <div className="px-3 py-2 border-b border-gray-100 mb-1">
                  <p className="text-xs font-bold text-gray-900 line-clamp-1">{fullName}</p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#005390] bg-[#005390]/10 px-2 py-0.5 rounded-full border border-[#005390]/20">
                      <Shield className="w-3 h-3" />
                      {roleTitle}
                    </span>
                  </div>
                </div>

                {/* My Profile */}
                <Link
                  to="/my-profile"
                  onClick={() => setShowProfileDropdown(false)}
                  className="flex items-center gap-2 px-3 py-2 text-xs text-gray-700 hover:bg-gray-100 rounded-xl font-medium cursor-pointer transition-colors"
                >
                  <User className="h-4 w-4 text-gray-500" />
                  My Profile
                </Link>

                {canSwitchPlatform && (
                  <Button
                    variant="ghost"
                    type="button"
                    disabled={isSwitchingPlatform}
                    onClick={handleSwitchToCrm}
                    className="w-full h-auto justify-start flex items-center gap-2 px-3 py-2 text-xs text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 rounded-xl font-medium cursor-pointer transition-colors"
                  >
                    <ArrowLeftRight className="h-4 w-4 text-emerald-600" />
                    {isSwitchingPlatform ? 'Switching...' : 'Switch to CRM'}
                  </Button>
                )}

                {isSuperAdmin && (
                  <Link
                    to="/global-settings"
                    onClick={() => setShowProfileDropdown(false)}
                    className="flex items-center gap-2 px-3 py-2 text-xs text-gray-700 hover:bg-gray-100 rounded-xl font-medium transition-colors"
                  >
                    <Settings className="h-4 w-4 text-gray-500" />
                    Global Settings
                  </Link>
                )}
                <Button
                  variant="ghost"
                  type="button"
                  onClick={handleLogout}
                  className="w-full h-auto justify-start flex items-center gap-2 px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-600 rounded-xl font-medium mt-1 border-t border-gray-100 cursor-pointer transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
