import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    dataLayer: any[]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    gtag: (...args: any[]) => void
  }
}

/**
 * GA4 measurement ID per hostname, from VITE_GA4_IDS in .env:
 * "host-one:G-XXXXXXXXXX,host-two:G-YYYYYYYYYY".
 * A hostname that is not listed sends nothing, so localhost stays untracked.
 */
const GA4_IDS = new Map<string, string>(
  String(import.meta.env.VITE_GA4_IDS ?? '')
    .split(',')
    .map((entry) => entry.split(':').map((part) => part.trim()))
    .filter(([host, id]) => host && id)
    .map(([host, id]) => [host.toLowerCase(), id]),
)

/** Maps a route to a short module name, sent with every page view. */
const getModule = (pathname: string): string | null => {
  if (!pathname) return null

  let path = pathname.toLowerCase()
  if (path.startsWith('/')) path = path.slice(1)
  if (path.endsWith('/')) path = path.slice(0, -1)

  if (!path) return 'dashboard'

  // Public / auth / onboarding
  if (path.startsWith('login')) return 'login'
  if (path.startsWith('public/assets')) return 'public_asset_qr'
  if (path.startsWith('setup')) return 'setup'
  if (path.startsWith('dashboard')) return 'dashboard'
  if (path.startsWith('my-profile') || path.startsWith('profile')) return 'profile'
  if (path.startsWith('company')) return 'company'

  // Property
  if (path.startsWith('property/create') || path.startsWith('property/edit')) return 'property_create'
  if (path.startsWith('property/')) return 'property_details'
  if (path.startsWith('property')) return 'property'

  // Residents
  if (path.startsWith('admin/residents/billing')) return 'resident_billing'
  if (path.startsWith('admin/residents/create')) return 'resident_create'
  if (path.startsWith('admin/residents/edit')) return 'resident_edit'
  if (path.startsWith('admin/residents/details')) {
    if (path.includes('/member/')) return 'resident_member_details'
    return 'resident_details'
  }
  if (path.startsWith('admin/residents')) return 'residents'

  // Employees
  if (path.startsWith('admin/employees/create')) return 'employee_create'
  if (path.startsWith('admin/employees/edit')) return 'employee_edit'
  if (path.startsWith('admin/employees/details')) return 'employee_details'
  if (path.startsWith('admin/employees')) return 'employees'

  // Medical
  if (path.startsWith('admin/medical/appointments')) return 'medical_appointments'
  if (path.startsWith('admin/medical')) return 'medical'

  // Billing
  if (path.startsWith('admin/billing-management')) return 'billing'

  // Shift roster
  if (path.startsWith('admin/shift-roster-management')) {
    if (path.includes('/employees/')) return 'shift_roster_employee'
    if (path.includes('/medical')) return 'shift_roster_medical'
    if (path.includes('/housekeeping')) return 'shift_roster_housekeeping'
    return 'shift_roster'
  }

  // Amenities
  if (path.startsWith('admin/amenities')) {
    if (path.includes('bookings')) return 'amenity_bookings'
    if (path === 'admin/amenities') return 'amenities'
    return 'amenity_details'
  }

  // Events
  if (path.startsWith('admin/events/create')) return 'events_create'
  if (path.startsWith('admin/events/edit')) return 'events_edit'
  if (path.startsWith('admin/events/venues')) return 'events_venues'
  if (path.startsWith('admin/events/list')) return 'events_list'
  if (path.startsWith('admin/events') && path.includes('registrations')) return 'events_registrations'
  if (path.startsWith('admin/events')) return 'events'

  // Admin settings
  if (path.startsWith('admin/settings/feedback/forms')) {
    if (path.includes('responses')) return 'feedback_form_responses'
    return 'feedback_form_builder'
  }
  if (path.startsWith('admin/settings/feedback')) return 'settings_feedback'
  if (path.startsWith('admin/settings/advertisements')) return 'settings_advertisements'
  if (path.startsWith('admin/settings/service-billing')) return 'settings_service_billing'
  if (path.startsWith('admin/settings/tasks')) return 'settings_tasks'
  if (path.startsWith('admin/settings/packages')) return 'settings_packages'
  if (path.startsWith('admin/settings/subscriptions')) return 'settings_subscriptions'
  if (path.startsWith('admin/settings')) return 'settings'

  // Other admin modules
  if (path.startsWith('admin/reports')) return 'reports'
  if (path.startsWith('admin/inventory')) return 'inventory'
  if (path.startsWith('admin/asset-management')) return 'assets'
  if (path.startsWith('admin/tickets') || path.startsWith('tickets')) return 'tickets'
  if (path.startsWith('admin/visitor-history')) return 'visitor_history'
  if (path.startsWith('admin/task-calendar')) return 'task_calendar'
  if (path.startsWith('admin/fnb-history') || path.startsWith('fnb-management')) return 'fnb'
  if (path.startsWith('admin/feedback-and-training')) return 'feedback_and_training'

  // Global settings
  if (path.startsWith('global-settings')) {
    const section = path.split('/')[1]
    if (!section) return 'global_settings'
    if (section === 'residents') {
      if (path.includes('billing')) return 'global_resident_billing'
      if (path.includes('details')) return 'global_resident_details'
      if (path.includes('edit')) return 'global_resident_edit'
      return 'global_residents'
    }
    return `global_${section.replace(/-/g, '_')}`
  }

  // Legacy top-level settings routes
  if (path.startsWith('settings')) {
    const section = path.split('/')[1]
    return section ? `settings_${section.replace(/-/g, '_')}` : 'settings'
  }

  if (path.startsWith('components')) return 'component_showcase'

  return path.split('/')[0].replace(/-/g, '_') || null
}

const initGA4 = (measurementId: string) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return

  try {
    if (!document.querySelector('[data-ga4-script]')) {
      window.dataLayer = window.dataLayer || []

      window.gtag = function () {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer.push(arguments)
      }

      const script = document.createElement('script')
      script.async = true
      script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`
      script.setAttribute('data-ga4-script', 'true')
      document.head.appendChild(script)

      window.gtag('js', new Date())
      window.gtag('config', measurementId, { send_page_view: false })
    }
  } catch (err) {
    console.error('GA4 init error:', err)
  }
}

/**
 * Sends a GA4 page_view (and module_view) on every route change.
 * Only the pathname is sent: query strings can carry search text such as resident names.
 */
export default function Analytics() {
  const { pathname } = useLocation()

  useEffect(() => {
    try {
      const measurementId = GA4_IDS.get(window.location.hostname)
      if (!measurementId) return

      initGA4(measurementId)

      const module = getModule(pathname)
      const pageLocation = window.location.origin + pathname

      window.gtag('event', 'page_view', {
        page_path: pathname,
        page_location: pageLocation,
        module: module || 'other',
      })

      if (!module) return

      window.gtag('event', 'module_view', {
        module,
        page_path: pathname,
      })
    } catch (err) {
      console.error('Analytics component error:', err)
    }
  }, [pathname])

  return null
}
