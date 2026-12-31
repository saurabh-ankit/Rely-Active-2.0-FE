import { lazy } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import Layout from '@/layouts/Layout'
import LoginPage from '@/pages/Login'
import { ProtectedRoute } from '@/components/common/ProtectedRoute'

const CompanyPage = lazy(() => import('@/pages/Company'))
const ComponentShowcase = lazy(() => import('@/pages/ComponentShowcase'))
const DashboardPage = lazy(() => import('@/pages/Dashboard'))
const ReportsPage = lazy(() => import('@/pages/Reports'))
const ReportPreviewPage = lazy(() => import('@/pages/Reports/ReportPreviewPage'))
const EmployeeDirectoryPage = lazy(() => import('@/pages/Employees'))
const ReportingHierarchyPage = lazy(() => import('@/pages/Employees/ReportingHierarchy'))
const GlobalSettingsPage = lazy(() => import('@/pages/GlobalSettings'))
const PropertyPage = lazy(() => import('@/pages/Property'))
const CreatePropertyPage = lazy(() => import('@/pages/Property/CreatePropertyPage'))
const PropertyDetailsPage = lazy(() => import('@/pages/Property/PropertyDetailsPage'))
const ResidentPage = lazy(() => import('@/pages/Resident'))
const HospitalizationReturnPage = lazy(
  () => import('@/pages/Resident/components/hospitalization/HospitalizationReturnPage'),
)
const HospitalizationNotePage = lazy(
  () => import('@/pages/Resident/components/hospitalization/HospitalizationNotePage'),
)
const ResidentBillingPage = lazy(() => import('@/pages/Resident').then((m) => ({ default: m.ResidentBillingPage })))
const SectionPage = lazy(() => import('@/pages/SectionPage'))
const SetupPage = lazy(() => import('@/pages/Setup'))
const PlatformSelectPage = lazy(() => import('@/pages/PlatformSelect'))
const AssetManagementPage = lazy(() => import('@/pages/AssetManagement'))
const FnbManagementPage = lazy(() => import('@/pages/FnbManagement'))
const UserProfilePage = lazy(() => import('@/pages/Profile'))
const TicketsPage = lazy(() => import('@/pages/Tickets'))
const GateManagementPage = lazy(() => import('@/pages/GateManagement'))
const EventsPage = lazy(() => import('@/pages/Events'))
const TaskCalendarPage = lazy(() => import('@/pages/ActivityCalendar'))
const EventForm = lazy(() => import('@/pages/Events/components/EventForm'))
const EventRegistrationsPage = lazy(() => import('@/pages/Events/components/EventRegistrations'))
const ShiftRosterPage = lazy(() => import('@/pages/ShiftRoster'))
const BillingManagementPage = lazy(() => import('@/pages/BillingManagement'))
const SettingsPage = lazy(() => import('@/pages/Settings'))
const MedicalPage = lazy(() => import('@/pages/Medical'))
const AppointmentBookingsPage = lazy(() => import('@/pages/Medical/components/appointments/AppointmentBookings'))
const AmenitiesPage = lazy(() => import('@/pages/Amenities'))
const PettyCashPage = lazy(() => import('@/pages/Expenses/PettyCash'))
const TaskChecklistPage = lazy(() => import('@/pages/TaskChecklist'))
const AmenityPage = lazy(() => import('@/pages/Amenities/AmenityPage'))
/** Old one-amenity history link → the amenity page's history tab. */
const AmenityHistoryRedirect = () => {
  const { amenityId } = useParams<{ amenityId: string }>()
  return <Navigate to={`/admin/amenities/${amenityId}?tab=history`} replace />
}
const InventoryPage = lazy(() => import('@/pages/Inventory'))
const FeedbackPage = lazy(() => import('@/pages/Feedback'))
const AdvertisementsPage = lazy(() => import('@/pages/Feedback/AdvertisementsPage'))
const ServiceBillingPage = lazy(() => import('@/pages/ServiceBilling'))
const FeedbackFormBuilder = lazy(() => import('@/pages/Feedback/FormBuilder'))
const FeedbackFormResponses = lazy(() => import('@/pages/Feedback/FormResponses'))
const InventorySettings = lazy(() => import('@/pages/GlobalSettings/Inventory'))
const AssetQrDetailsPage = lazy(() => import('@/pages/Public/AssetQrDetails'))

export default function RootRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/public/assets/:assetId" element={<AssetQrDetailsPage />} />
      <Route
        path="/setup"
        element={
          <ProtectedRoute>
            <SetupPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <PlatformSelectPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/select-platform"
        element={
          <ProtectedRoute>
            <PlatformSelectPage />
          </ProtectedRoute>
        }
      />

      {/* Protected Operations Console Routes */}
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="my-profile" element={<UserProfilePage />} />
        <Route path="profile" element={<UserProfilePage />} />
        <Route path="company" element={<CompanyPage />} />
        <Route path="property" element={<PropertyPage />} />
        <Route path="property/create" element={<CreatePropertyPage />} />
        <Route path="property/edit/:id" element={<CreatePropertyPage />} />
        <Route path="property/:id" element={<PropertyDetailsPage />} />
        <Route
          path="global-settings/inventory/*"
          element={
            <ProtectedRoute requireSuperAdmin>
              <InventorySettings />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/users"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="users" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/residents"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="residents" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/fnb-meal-slots"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="fnb-meal-slots" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/fnb-packages"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="fnb-packages" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/fnb-dishes"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="fnb-dishes" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/specializations"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="specializations" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/vitals"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="vitals" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/lab-tests"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="lab-tests" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/global-services"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="global-services" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/tasks"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="tasks" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/packages"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="packages" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/tax"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="gst-tax" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/incident-sops"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="incident-sops" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/departments"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="departments" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/amenities"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="amenities" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/residents/edit/:id"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="edit-resident" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/residents/details/:id"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="view-resident" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/residents/details/:id/member/:memberId"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="view-resident" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/residents/billing"
          element={
            <ProtectedRoute requireSuperAdmin>
              <ResidentBillingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/residents/billing/:id"
          element={
            <ProtectedRoute requireSuperAdmin>
              <ResidentBillingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/create-user"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="create-user" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/edit-user/:id"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="edit-user" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/users/details/:id"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="view-user" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/permissions"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="permissions" />
            </ProtectedRoute>
          }
        />
        <Route
          path="global-settings/permissions/:userId"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="permissions" />
            </ProtectedRoute>
          }
        />
        <Route path="components" element={<ComponentShowcase />} />

        {/* rely-active-1.0 Side Nav Routes */}
        <Route
          path="admin/residents"
          element={
            <ProtectedRoute resourceKey="RESIDENT" action="view">
              <ResidentPage initialView="list" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/residents/create"
          element={
            <ProtectedRoute resourceKey="RESIDENT" action="create">
              <ResidentPage initialView="create" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/residents/edit/:id"
          element={
            <ProtectedRoute resourceKey="RESIDENT" action="update">
              <ResidentPage initialView="edit" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/residents/details/:id"
          element={
            <ProtectedRoute resourceKey="RESIDENT" action="view">
              <ResidentPage initialView="view" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/residents/details/:id/hospitalization-note"
          element={
            <ProtectedRoute resourceKey="RESIDENT.MEDICAL" action="update">
              <HospitalizationNotePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/residents/details/:id/hospitalization-return"
          element={
            <ProtectedRoute resourceKey="RESIDENT.MEDICAL" action="update">
              <HospitalizationReturnPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/residents/details/:id/member/:memberId"
          element={
            <ProtectedRoute resourceKey="RESIDENT" action="view">
              <ResidentPage initialView="view" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/residents/billing"
          element={
            <ProtectedRoute resourceKey="RESIDENT" action="view">
              <ResidentBillingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/residents/billing/:id"
          element={
            <ProtectedRoute resourceKey="RESIDENT" action="view">
              <ResidentBillingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/reports"
          element={
            <ProtectedRoute resourceKey="REPORTS" action="view">
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/reports/:reportKey"
          element={
            <ProtectedRoute resourceKey="REPORTS" action="view">
              <ReportPreviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/expenses/petty-cash"
          element={
            <ProtectedRoute resourceKey="EXPENSES.PETTY_CASH" action="view">
              <PettyCashPage />
            </ProtectedRoute>
          }
        />
        <Route path="admin/expenses" element={<Navigate to="/admin/expenses/petty-cash" replace />} />
        <Route
          path="admin/amenities"
          element={
            <ProtectedRoute resourceKey="AMENITIES" action="view">
              <AmenitiesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/amenities/bookings"
          element={
            <ProtectedRoute resourceKey="AMENITIES" action="view">
              <AmenityPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/amenities/:amenityId"
          element={
            <ProtectedRoute resourceKey="AMENITIES" action="view">
              <AmenityPage />
            </ProtectedRoute>
          }
        />
        <Route path="admin/amenities/:amenityId/bookings" element={<AmenityHistoryRedirect />} />
        <Route
          path="admin/employees"
          element={
            <ProtectedRoute resourceKey="EMPLOYEE.DIRECTORY" action="view">
              <EmployeeDirectoryPage initialView="list" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/employees/hierarchy"
          element={
            <ProtectedRoute resourceKey="EMPLOYEE.DIRECTORY" action="view">
              <ReportingHierarchyPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/employees/create"
          element={
            <ProtectedRoute resourceKey="EMPLOYEE.DIRECTORY" action="create">
              <EmployeeDirectoryPage initialView="create" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/employees/edit/:id"
          element={
            <ProtectedRoute resourceKey="EMPLOYEE.DIRECTORY" action="update">
              <EmployeeDirectoryPage initialView="edit" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/employees/details/:id"
          element={
            <ProtectedRoute resourceKey="EMPLOYEE" action="view">
              <EmployeeDirectoryPage initialView="view" />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/medical/appointments/:shiftEmployeeDateId"
          element={
            <ProtectedRoute resourceKey="MEDICAL" action="view">
              <AppointmentBookingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/medical/*"
          element={
            <ProtectedRoute resourceKey="MEDICAL" action="view">
              <MedicalPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/medical"
          element={
            <ProtectedRoute resourceKey="MEDICAL" action="view">
              <MedicalPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/billing-management/*"
          element={
            <ProtectedRoute resourceKey="BILLING" action="view">
              <BillingManagementPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="admin/shift-roster-management"
          element={
            <ProtectedRoute resourceKey="ROSTER" action="view">
              <ShiftRosterPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/shift-roster-management/employees/:employeeId"
          element={
            <ProtectedRoute resourceKey="ROSTER" action="view">
              <ShiftRosterPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/shift-roster-management/employees/:employeeId/:sub"
          element={
            <ProtectedRoute resourceKey="ROSTER" action="view">
              <ShiftRosterPage />
            </ProtectedRoute>
          }
        />
        {/* Legacy Medical / Housekeeping category URLs */}
        <Route
          path="admin/shift-roster-management/medical"
          element={<Navigate to="/admin/shift-roster-management" replace />}
        />
        <Route
          path="admin/shift-roster-management/housekeeping"
          element={<Navigate to="/admin/shift-roster-management?tab=areas" replace />}
        />
        <Route
          path="admin/shift-roster-management/medical/employees/:employeeId"
          element={
            <ProtectedRoute resourceKey="ROSTER" action="view">
              <ShiftRosterPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/shift-roster-management/medical/employees/:employeeId/:sub"
          element={
            <ProtectedRoute resourceKey="ROSTER" action="view">
              <ShiftRosterPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/shift-roster-management/:category"
          element={<Navigate to="/admin/shift-roster-management" replace />}
        />
        <Route
          path="admin/visitor-history"
          element={
            <ProtectedRoute resourceKey="GNS" action="view">
              <GateManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/task-checklist"
          element={
            <ProtectedRoute resourceKey="TASK_CHECKLIST" action="view">
              <TaskChecklistPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/task-calendar"
          element={
            <ProtectedRoute resourceKey="ACTIVITY_CALENDAR" action="view">
              <TaskCalendarPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/events"
          element={
            <ProtectedRoute resourceKey="EVENTS" action="view">
              <EventsPage />
            </ProtectedRoute>
          }
        />
        <Route path="admin/events/list" element={<Navigate to="/admin/events?tab=list" replace />} />
        <Route path="admin/events/venues" element={<Navigate to="/admin/events?tab=venues" replace />} />
        <Route path="admin/events/create" element={<Navigate to="/admin/events" replace />} />
        <Route path="admin/events/edit/:eventId" element={<EventForm />} />
        <Route path="admin/events/:eventId/registrations" element={<EventRegistrationsPage />} />
        <Route
          path="admin/settings/feedback"
          element={
            <ProtectedRoute resourceKey="SETTINGS" action="view">
              <FeedbackPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/settings/advertisements"
          element={
            <ProtectedRoute resourceKey="SETTINGS" action="view">
              <AdvertisementsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/settings/service-billing"
          element={
            <ProtectedRoute resourceKey="SETTINGS.SERVICE_BILLING" action="view">
              <ServiceBillingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/settings/feedback/forms/create"
          element={
            <ProtectedRoute resourceKey="SETTINGS" action="create">
              <FeedbackFormBuilder />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/settings/feedback/forms/edit/:id"
          element={
            <ProtectedRoute resourceKey="SETTINGS" action="view">
              <FeedbackFormBuilder />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/settings/feedback/forms/:id/responses"
          element={
            <ProtectedRoute resourceKey="SETTINGS" action="view">
              <FeedbackFormResponses />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/fnb-history"
          element={
            <ProtectedRoute resourceKey="FNB" action="view">
              <FnbManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="fnb-management"
          element={
            <ProtectedRoute resourceKey="FNB" action="view">
              <FnbManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/inventory/*"
          element={
            <ProtectedRoute resourceKey="INVENTORY" action="view">
              <InventoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/asset-management"
          element={
            <ProtectedRoute resourceKey="ASSET" action="view">
              <AssetManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/tickets"
          element={
            <ProtectedRoute resourceKey="TICKETS" action="view">
              <TicketsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="tickets"
          element={
            <ProtectedRoute resourceKey="TICKETS" action="view">
              <TicketsPage />
            </ProtectedRoute>
          }
        />
        <Route path="admin/feedback-and-training" element={<SectionPage title="Feedback And Training" />} />

        {/* Facility & Operations Settings Routes */}
        <Route path="admin/settings" element={<SettingsPage initialView="main" />} />
        <Route path="admin/settings/tasks" element={<Navigate to="/admin/medical?section=care&tab=tasks" replace />} />
        <Route
          path="admin/settings/packages"
          element={<Navigate to="/admin/medical?section=care&tab=packages" replace />}
        />
        <Route
          path="admin/settings/subscriptions"
          element={<Navigate to="/admin/medical?section=care&tab=subscriptions" replace />}
        />
        <Route path="settings" element={<Navigate to="/admin/settings" replace />} />
        <Route path="settings/tasks" element={<Navigate to="/admin/medical?section=care&tab=tasks" replace />} />
        <Route path="settings/packages" element={<Navigate to="/admin/medical?section=care&tab=packages" replace />} />
        <Route path="settings/care" element={<Navigate to="/admin/medical?section=care&tab=subscriptions" replace />} />
        <Route
          path="settings/subscriptions"
          element={<Navigate to="/admin/medical?section=care&tab=subscriptions" replace />}
        />

        {/* Setting fallbacks */}
        <Route path="personal-care-tasks" element={<SectionPage title="Personal Care Tasks (ADL)" />} />
        <Route
          path="vitals"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="vitals" />
            </ProtectedRoute>
          }
        />
        <Route
          path="lab-tests"
          element={
            <ProtectedRoute requireSuperAdmin>
              <GlobalSettingsPage initialView="lab-tests" />
            </ProtectedRoute>
          }
        />
        <Route path="lab-report" element={<SectionPage title="Lab Report Settings" />} />
        <Route path="care-features" element={<SectionPage title="Care Tasks & Features" />} />
        <Route path="room-features" element={<SectionPage title="Room Features" />} />
        <Route path="feedback" element={<SectionPage title="Feedback Forms" />} />
        <Route path="document-templates" element={<SectionPage title="Resident Document Templates" />} />
        <Route path="consent-templates" element={<SectionPage title="Resident Consent Templates" />} />
        <Route path="daily-routines" element={<SectionPage title="Daily Routine Templates" />} />
        <Route path="whatsapp" element={<SectionPage title="WhatsApp Manager" />} />
        <Route path="locations" element={<Navigate to="/property" replace />} />
        <Route path="locations/create" element={<Navigate to="/property/create" replace />} />
        <Route path="locations/edit/:id" element={<CreatePropertyPage />} />
        <Route path="device-permissions" element={<SectionPage title="Device Permissions" />} />
        <Route path="email-config" element={<SectionPage title="Email Configuration" />} />
        <Route path="tokens" element={<SectionPage title="Token & License Management" />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
