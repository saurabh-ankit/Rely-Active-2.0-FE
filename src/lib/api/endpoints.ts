import { clinicalResidentUrl } from '@/lib/clinicalSubject'

export const BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string) ||
  (import.meta.env.VITE_API_URL as string) ||
  'http://localhost:3002/api/v1'

// Helper to construct location-scoped endpoints with locationId query parameter
export const buildLocationEndpoint = (path: string, locationId?: string | null): string => {
  if (!locationId) return `${BASE_URL}${path}`
  const joiner = path.includes('?') ? '&' : '?'
  return `${BASE_URL}${path}${joiner}locationId=${encodeURIComponent(locationId)}`
}

export const API_ENDPOINTS = {
  // =========================================================================
  // GLOBAL ENDPOINTS (System, Authentication, Company, & SuperAdmin Config)
  // =========================================================================
  auth: {
    login: `${BASE_URL}/auth/login`,
    profile: `${BASE_URL}/auth/profile`,
    exchangeSwitchToken: `${BASE_URL}/crm/exchange-switch-token`,
    switchToCrm: `${BASE_URL}/crm/switch-to-crm`,
  },

  company: {
    getAll: `${BASE_URL}/company`,
    getById: (id: string) => `${BASE_URL}/company/${id}`,
    create: `${BASE_URL}/company`,
    update: (id: string) => `${BASE_URL}/company/${id}`,
    getSetupStatus: `${BASE_URL}/company/company-setup/status`,
  },

  property: {
    getAll: `${BASE_URL}/property`,
    getById: (id: string) => `${BASE_URL}/property/${id}`,
    unitPicker: (id: string) => `${BASE_URL}/property/${id}/unit-picker`,
    amenities: (id: string) => `${BASE_URL}/property/${id}/amenities`,
    nameAvailability: `${BASE_URL}/property/name-availability`,
    create: `${BASE_URL}/property`,
    update: (id: string) => `${BASE_URL}/property/${id}`,
    delete: (id: string) => `${BASE_URL}/property/${id}`,
    /** Active admins employees can report to. */
    admins: (id: string) => `${BASE_URL}/property/${id}/admins`,
    /** Who reports to whom at the property. */
    reportingTree: (id: string) => `${BASE_URL}/property/${id}/reporting-tree`,
  },

  resident: {
    getAll: `${BASE_URL}/residents`,
    getById: (id: string) => `${BASE_URL}/residents/${id}`,
    getByUnit: (unitId: string) => `${BASE_URL}/residents/unit/${unitId}`,
    create: `${BASE_URL}/residents`,
    update: (id: string) => `${BASE_URL}/residents/${id}`,
    unitChangeImpact: (id: string) => `${BASE_URL}/residents/${id}/unit-change-impact`,
    delete: (id: string) => `${BASE_URL}/residents/${id}`,
    login: `${BASE_URL}/residents/auth/login`,
    billing: (id: string) => `${BASE_URL}/residents/billing/${id}`,
    // Clinical routes take a clinical subject id (resident, or `residentId:familyMemberId`); see lib/clinicalSubject.
    careTeam: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/care-team`),
    careTeamCandidates: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/care-team/candidates`),
    removeCareTeamMember: (residentId: string, memberId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/care-team/${memberId}`),
    clinical: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, '/clinical'),
    condition: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/condition`),
    labReports: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/lab-reports`),
    labReport: (residentId: string, id: string) => clinicalResidentUrl(BASE_URL, residentId, `/lab-reports/${id}`),
    medicines: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/medicines`),
    medications: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/medications`),
    medication: (residentId: string, id: string) => clinicalResidentUrl(BASE_URL, residentId, `/medications/${id}`),
    insulin: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/insulin`),
    insulinItem: (residentId: string, id: string) => clinicalResidentUrl(BASE_URL, residentId, `/insulin/${id}`),
    medicationAdministrations: (residentId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/medication-administrations`),
    vitals: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/vitals`),
    vital: (residentId: string, id: string) => clinicalResidentUrl(BASE_URL, residentId, `/vitals/${id}`),
    allergies: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/allergies`),
    allergy: (residentId: string, id: string) => clinicalResidentUrl(BASE_URL, residentId, `/allergies/${id}`),
    fluidBalance: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/fluid-balance`),
    fluidBalanceSummary: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/fluid-balance/summary`),
    fluidBalanceItem: (residentId: string, id: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/fluid-balance/${id}`),
    incidents: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/incidents`),
    incident: (residentId: string, id: string) => clinicalResidentUrl(BASE_URL, residentId, `/incidents/${id}`),
    incidentSop: (residentId: string, incidentId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/incidents/${incidentId}/sop`),
    incidentSopStep: (residentId: string, incidentId: string, stepId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/incidents/${incidentId}/sop/${stepId}`),
    documents: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/documents`),
    // The resident's own money; family members have none, so these take a plain resident id.
    pettyCash: (residentId: string) => `${BASE_URL}/residents/${residentId}/petty-cash`,
    pettyCashSummary: (residentId: string) => `${BASE_URL}/residents/${residentId}/petty-cash/summary`,
    pettyCashExport: (residentId: string) => `${BASE_URL}/residents/${residentId}/petty-cash/export`,
    pettyCashEntry: (residentId: string, id: string) => `${BASE_URL}/residents/${residentId}/petty-cash/${id}`,
    assets: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/assets`),
    timeline: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/timeline`),
    /** Nurses' handoff notes (read only); `?date=` = written that day. */
    handoffNotes: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/handoff-notes`),
    hospitalizationRequests: (residentId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/hospitalization/requests`),
    hospitalizationActive: (residentId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/hospitalization/requests/active`),
    hospitalizationRequest: (residentId: string, requestId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/hospitalization/requests/${requestId}`),
    hospitalizationNote: (residentId: string, requestId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/hospitalization/requests/${requestId}/note`),
    hospitalizationSubmit: (residentId: string, requestId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/hospitalization/requests/${requestId}/submit`),
    hospitalizationDetailsPdf: (residentId: string, requestId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/hospitalization/requests/${requestId}/details-pdf`),
    hospitalizationReturn: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/hospitalization/return`),
    hospitalizationReturnDraft: (residentId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/hospitalization/return-draft`),
    hospitalizationHistory: (residentId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/hospitalization/history`),
    servicePausesAvailable: (residentId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/service-pauses/available`),
    servicePauses: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/service-pauses`),
    servicePausesResume: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/service-pauses/resume`),
    lifeRecord: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/life-record`),
    lifeRecordDocument: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/life-record/document`),
    lifeRecordHospitalDeath: (residentId: string) =>
      clinicalResidentUrl(BASE_URL, residentId, `/life-record/hospital-death`),
    inOut: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/in-out`),
    markOut: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/in-out/out`),
    markIn: (residentId: string) => clinicalResidentUrl(BASE_URL, residentId, `/in-out/in`),
    guardians: (residentId: string) => `${BASE_URL}/residents/${residentId}/guardians`,
    guardian: (residentId: string, id: string) => `${BASE_URL}/residents/${residentId}/guardians/${id}`,
  },

  dashboard: {
    getStats: (locationId?: string | null) =>
      locationId && locationId !== 'ALL'
        ? `${BASE_URL}/location/${encodeURIComponent(locationId)}/dashboard/stats`
        : `${BASE_URL}/dashboard/stats`,
    getAnalytics: (tab: string, locationId?: string | null) =>
      locationId && locationId !== 'ALL'
        ? `${BASE_URL}/location/${encodeURIComponent(locationId)}/dashboard/analytics/${tab}`
        : `${BASE_URL}/dashboard/analytics/${tab}`,
    /** Visible tabs: one setting per company, applied to all of its properties. */
    settings: (locationId?: string | null) =>
      locationId && locationId !== 'ALL'
        ? `${BASE_URL}/location/${encodeURIComponent(locationId)}/dashboard/settings`
        : `${BASE_URL}/dashboard/settings`,
  },

  reports: {
    list: (locationId: string) => `${BASE_URL}/location/${encodeURIComponent(locationId)}/reports`,
    export: (locationId: string, report: string) =>
      `${BASE_URL}/location/${encodeURIComponent(locationId)}/reports/${report}/export`,
    preview: (locationId: string, report: string) =>
      `${BASE_URL}/location/${encodeURIComponent(locationId)}/reports/${report}/preview`,
  },

  globalRbac: {
    getRoles: `${BASE_URL}/roles`,
    createRole: `${BASE_URL}/roles`,
    updateRolePermissions: (roleId: string) => `${BASE_URL}/roles/${roleId}/permissions`,
    getResources: `${BASE_URL}/resources`,
    getDepartments: `${BASE_URL}/departments`,
    getModules: `${BASE_URL}/permissions/modules`,
    getPermissions: `${BASE_URL}/permissions`,
  },

  // =========================================================================
  // LOCATION-SCOPED MODULE ENDPOINTS (Triggered from Side-Bar Modules)
  // =========================================================================
  user: {
    getUsers: `${BASE_URL}/users`,
    getUsersForLocation: (locationId?: string | null) => buildLocationEndpoint('/users', locationId),
    createUser: `${BASE_URL}/users`,
    getUserById: (id: string) => `${BASE_URL}/users/${id}`,
    updateUser: (id: string) => `${BASE_URL}/users/${id}`,
    assignRole: (id: string) => `${BASE_URL}/users/${id}/roles`,
    updateProperties: (id: string) => `${BASE_URL}/users/${id}/properties`,
    updatePermissions: (id: string) => `${BASE_URL}/users/${id}/permissions`,
    getAccessibleProperties: `${BASE_URL}/users/accessible-properties`,
    crmOptions: `${BASE_URL}/crm/options`,
    activitySummary: (id: string) => `${BASE_URL}/users/${id}/activity/summary`,
    activityRecords: (id: string) => `${BASE_URL}/users/${id}/activity/records`,
    activityWorkLog: (id: string) => `${BASE_URL}/users/${id}/activity/work-log`,
  },

  rbac: {
    getRoles: `${BASE_URL}/roles`,
    createRole: `${BASE_URL}/roles`,
    updateRolePermissions: (roleId: string) => `${BASE_URL}/roles/${roleId}/permissions`,
    getResources: `${BASE_URL}/resources`,
    getLocationPermissions: (userId: string, locationId: string) =>
      `${BASE_URL}/resources/users/${userId}/location-permissions?locationId=${locationId}`,
    saveLocationPermissions: (userId: string) => `${BASE_URL}/resources/users/${userId}/location-permissions`,
    getDepartments: `${BASE_URL}/departments`,
    createDepartment: `${BASE_URL}/departments`,
    getDepartmentFlows: `${BASE_URL}/departments/flows`,
    getManagedDepartments: `${BASE_URL}/departments/manage`,
    updateDepartment: (id: string) => `${BASE_URL}/departments/${id}`,
    // Spending limits (Super Admin)
    departmentBudget: (id: string) => `${BASE_URL}/departments/${id}/budget`,
    deactivateDepartment: (id: string) => `${BASE_URL}/departments/${id}`,
    createDesignation: (departmentId: string) => `${BASE_URL}/departments/${departmentId}/designations`,
    updateDesignation: (id: string) => `${BASE_URL}/departments/designations/${id}`,
    getModules: `${BASE_URL}/permissions/modules`,
    getPermissions: `${BASE_URL}/permissions`,
  },

  // Side-bar Module Endpoints
  modules: {
    employees: (locationId?: string | null) => buildLocationEndpoint('/users', locationId),
    residents: (locationId?: string | null) => buildLocationEndpoint('/residents', locationId),
    tickets: (locationId?: string | null) => buildLocationEndpoint('/tickets', locationId),
    security: (locationId?: string | null) => buildLocationEndpoint('/security', locationId),
    inventory: (locationId?: string | null) => buildLocationEndpoint('/inventory', locationId),
    assets: (locationId?: string | null) => buildLocationEndpoint('/assets', locationId),
    gate: (locationId: string) => `${BASE_URL}/location/${locationId}/gate`,
  },

  // Asset Management Endpoints
  assetManagement: {
    categories: {
      list: `${BASE_URL}/location/:locationId/assets/categories`,
      create: `${BASE_URL}/location/:locationId/assets/categories`,
      get: `${BASE_URL}/location/:locationId/assets/categories/:id`,
      update: `${BASE_URL}/location/:locationId/assets/categories/:id`,
      delete: `${BASE_URL}/location/:locationId/assets/categories/:id`,
    },
    vendors: {
      list: `${BASE_URL}/location/:locationId/assets/vendors`,
      create: `${BASE_URL}/location/:locationId/assets/vendors`,
      get: `${BASE_URL}/location/:locationId/assets/vendors/:id`,
      update: `${BASE_URL}/location/:locationId/assets/vendors/:id`,
      delete: `${BASE_URL}/location/:locationId/assets/vendors/:id`,
      dropdown: `${BASE_URL}/location/:locationId/assets/vendors/dropdown/list`,
    },
    items: {
      list: `${BASE_URL}/location/:locationId/assets/items`,
      create: `${BASE_URL}/location/:locationId/assets/items`,
      get: `${BASE_URL}/location/:locationId/assets/items/:id`,
      update: `${BASE_URL}/location/:locationId/assets/items/:id`,
      delete: `${BASE_URL}/location/:locationId/assets/items/:id`,
      dropdown: `${BASE_URL}/location/:locationId/assets/items/dropdown/list`,
    },
    assets: {
      list: `${BASE_URL}/location/:locationId/assets`,
      create: `${BASE_URL}/location/:locationId/assets`,
      get: `${BASE_URL}/location/:locationId/assets/:id`,
      update: `${BASE_URL}/location/:locationId/assets/:id`,
      delete: `${BASE_URL}/location/:locationId/assets/:id`,
      makeAvailable: `${BASE_URL}/location/:locationId/assets/:id/make-available`,
      regenerateQr: `${BASE_URL}/location/:locationId/assets/:id/regenerate-qr`,
      timeline: `${BASE_URL}/location/:locationId/assets/:id/timeline`,
      stats: `${BASE_URL}/location/:locationId/assets/stats`,
      warrantiesExpiring: `${BASE_URL}/location/:locationId/assets/stats/warranties-expiring`,
      transferred: `${BASE_URL}/location/:locationId/assets/stats/transferred`,
      publicGet: `${BASE_URL}/public/assets/:assetId`,
    },
    assignments: {
      list: `${BASE_URL}/location/:locationId/assets/assignments`,
      create: `${BASE_URL}/location/:locationId/assets/assignments`,
      get: `${BASE_URL}/location/:locationId/assets/assignments/:id`,
      return: `${BASE_URL}/location/:locationId/assets/assignments/:id/return`,
      active: `${BASE_URL}/location/:locationId/assets/assignments/active/list`,
    },
    assignees: {
      employees: `${BASE_URL}/location/:locationId/assets/assignees/employees`,
      residents: `${BASE_URL}/location/:locationId/assets/assignees/residents`,
      patients: `${BASE_URL}/location/:locationId/assets/assignees/patients`,
      rooms: `${BASE_URL}/location/:locationId/assets/assignees/rooms`,
      beds: `${BASE_URL}/location/:locationId/assets/assignees/beds`,
    },
    maintenance: {
      serviceLogs: {
        list: `${BASE_URL}/location/:locationId/assets/maintenance/service-logs`,
        create: `${BASE_URL}/location/:locationId/assets/maintenance/service-logs`,
        update: `${BASE_URL}/location/:locationId/assets/maintenance/service-logs/:id`,
        delete: `${BASE_URL}/location/:locationId/assets/maintenance/service-logs/:id`,
        complete: `${BASE_URL}/location/:locationId/assets/maintenance/service-logs/:id/complete`,
      },
      warranties: {
        list: `${BASE_URL}/location/:locationId/assets/maintenance/warranties`,
        create: `${BASE_URL}/location/:locationId/assets/maintenance/warranties`,
        update: `${BASE_URL}/location/:locationId/assets/maintenance/warranties/:id`,
        delete: `${BASE_URL}/location/:locationId/assets/maintenance/warranties/:id`,
      },
      calibrations: {
        list: `${BASE_URL}/location/:locationId/assets/maintenance/calibrations`,
        create: `${BASE_URL}/location/:locationId/assets/maintenance/calibrations`,
        update: `${BASE_URL}/location/:locationId/assets/maintenance/calibrations/:id`,
        delete: `${BASE_URL}/location/:locationId/assets/maintenance/calibrations/:id`,
      },
      upcoming: `${BASE_URL}/location/:locationId/assets/maintenance/upcoming`,
    },
    compliance: {
      certifications: {
        list: `${BASE_URL}/location/:locationId/assets/compliance/certifications`,
        create: `${BASE_URL}/location/:locationId/assets/compliance/certifications`,
        update: `${BASE_URL}/location/:locationId/assets/compliance/certifications/:id`,
        delete: `${BASE_URL}/location/:locationId/assets/compliance/certifications/:id`,
        expiring: `${BASE_URL}/location/:locationId/assets/compliance/certifications/expiring`,
      },
      inspections: {
        list: `${BASE_URL}/location/:locationId/assets/compliance/inspections`,
        create: `${BASE_URL}/location/:locationId/assets/compliance/inspections`,
        update: `${BASE_URL}/location/:locationId/assets/compliance/inspections/:id`,
        delete: `${BASE_URL}/location/:locationId/assets/compliance/inspections/:id`,
      },
      training: {
        list: `${BASE_URL}/location/:locationId/assets/compliance/training`,
        create: `${BASE_URL}/location/:locationId/assets/compliance/training`,
        update: `${BASE_URL}/location/:locationId/assets/compliance/training/:id`,
        delete: `${BASE_URL}/location/:locationId/assets/compliance/training/:id`,
      },
      status: `${BASE_URL}/location/:locationId/assets/compliance/status`,
    },
    bulk: {
      template: `${BASE_URL}/location/:locationId/assets/bulk/template`,
      upload: `${BASE_URL}/location/:locationId/assets/bulk/upload`,
    },
    complianceStatus: {
      get: `${BASE_URL}/location/:locationId/assets/compliance/status`,
    },
    transfer: {
      accept: `${BASE_URL}/location/:locationId/assets/:id/transfer/accept`,
      reject: `${BASE_URL}/location/:locationId/assets/:id/transfer/reject`,
    },
    itemRequests: {
      list: `${BASE_URL}/location/:locationId/assets/item-requests`,
      create: `${BASE_URL}/location/:locationId/assets/item-requests`,
      get: `${BASE_URL}/location/:locationId/assets/item-requests/:id`,
      update: `${BASE_URL}/location/:locationId/assets/item-requests/:id`,
      delete: `${BASE_URL}/location/:locationId/assets/item-requests/:id`,
      scan: `${BASE_URL}/location/:locationId/assets/item-requests/scan`,
      approve: `${BASE_URL}/location/:locationId/assets/item-requests/:id/approve`,
      decline: `${BASE_URL}/location/:locationId/assets/item-requests/:id/decline`,
    },
  },

  // Ticket Management Endpoints
  tickets: {
    list: (locationId?: string | null) => buildLocationEndpoint('/tickets', locationId),
    stats: (locationId?: string | null) => buildLocationEndpoint('/tickets/stats', locationId),
    categories: (locationId?: string | null) => buildLocationEndpoint('/tickets/categories', locationId),
    units: (locationId?: string | null) => buildLocationEndpoint('/tickets/units', locationId),
    assignableEmployees: (locationId?: string | null, departmentId?: string, jobCategoryId?: string) => {
      let endpoint = buildLocationEndpoint('/tickets/assignable-employees', locationId)
      const params: string[] = []
      if (departmentId) params.push(`departmentId=${encodeURIComponent(departmentId)}`)
      if (jobCategoryId) params.push(`jobCategoryId=${encodeURIComponent(jobCategoryId)}`)
      if (params.length > 0) {
        endpoint += (endpoint.includes('?') ? '&' : '?') + params.join('&')
      }
      return endpoint
    },
    create: (locationId?: string | null) => buildLocationEndpoint('/tickets', locationId),
    get: (id: string, locationId?: string | null) => buildLocationEndpoint(`/tickets/${id}`, locationId),
    update: (id: string, locationId?: string | null) => buildLocationEndpoint(`/tickets/${id}`, locationId),
    updateOptions: (id: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/options`, locationId),
    updateStatus: (id: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/status`, locationId),
    assign: (id: string, locationId?: string | null) => buildLocationEndpoint(`/tickets/${id}/assign`, locationId),
    verify: (id: string, locationId?: string | null) => buildLocationEndpoint(`/tickets/${id}/verify`, locationId),
    startWork: (id: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/start-work`, locationId),
    complete: (id: string, locationId?: string | null) => buildLocationEndpoint(`/tickets/${id}/complete`, locationId),
    close: (id: string, locationId?: string | null) => buildLocationEndpoint(`/tickets/${id}/close`, locationId),
    editWorkDetails: (id: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/work-details`, locationId),
    /** What the outsourced person of a ticket is owed, their payments and the commission */
    settlement: (id: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/settlement`, locationId),
    settlementPayments: (id: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/settlement/payments`, locationId),
    charges: (id: string, locationId?: string | null) => buildLocationEndpoint(`/tickets/${id}/charges`, locationId),
    charge: (id: string, chargeId: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/charges/${chargeId}`, locationId),
    waiveCharge: (id: string, chargeId: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/charges/${chargeId}/waive`, locationId),
    adjustCharge: (id: string, chargeId: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/charges/${chargeId}/adjust`, locationId),
    /** Bills a closed ticket now, when its billing cycle is Immediate */
    invoice: (id: string, locationId?: string | null) => buildLocationEndpoint(`/tickets/${id}/invoice`, locationId),
    chargeHistory: (id: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/charges/history`, locationId),
    addComment: (id: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/comments`, locationId),
    delete: (id: string, locationId?: string | null) => buildLocationEndpoint(`/tickets/${id}`, locationId),
    /** Auto-assign toggle and response time per department of the property */
    autoAssignSettings: (locationId?: string | null) =>
      buildLocationEndpoint('/tickets/auto-assign-settings', locationId),
    /** Who the ticket was offered to and what each staff member answered */
    autoAssignLog: (id: string, locationId?: string | null) =>
      buildLocationEndpoint(`/tickets/${id}/auto-assign-log`, locationId),
  },

  // Gate Management Endpoints
  gate: {
    stats: (locationId: string) => `${BASE_URL}/location/${locationId}/gate/stats`,
    entries: (locationId: string) => `${BASE_URL}/location/${locationId}/gate/entries`,
    preapproved: (locationId: string) => `${BASE_URL}/location/${locationId}/gate/preapproved`,
    updateEntryStatus: (locationId: string, entryId: string) =>
      `${BASE_URL}/location/${locationId}/gate/entries/${entryId}/status`,
    addEntryItems: (locationId: string, entryId: string) =>
      `${BASE_URL}/location/${locationId}/gate/entries/${entryId}/items`,
  },

  // Food & Beverage (F&B) Management Endpoints
  fnb: {
    packages: {
      list: (locId: string) => buildLocationEndpoint('/fnb/packages', locId),
      create: `${BASE_URL}/fnb/packages`,
      update: (id: string) => `${BASE_URL}/fnb/packages/${id}`,
      delete: (id: string) => `${BASE_URL}/fnb/packages/${id}`,
    },
    mealSlots: {
      list: (locId: string) => buildLocationEndpoint('/fnb/meal-slots', locId),
      propertyMealSlots: (locId: string) => `${BASE_URL}/fnb/property-meal-slots?locId=${encodeURIComponent(locId)}`,
      create: `${BASE_URL}/fnb/meal-slots`,
      update: (id: string) => `${BASE_URL}/fnb/meal-slots/${id}`,
      delete: (id: string) => `${BASE_URL}/fnb/meal-slots/${id}`,
      global: `${BASE_URL}/fnb/meal-slots/global`,
    },
    specialSlots: {
      list: (locId: string) => buildLocationEndpoint('/fnb/special-slots', locId),
      propertySpecialSlots: (locId: string) =>
        `${BASE_URL}/fnb/property-special-slots?locId=${encodeURIComponent(locId)}`,
      syncDishes: `${BASE_URL}/fnb/property-special-slots/sync-dishes`,
      create: `${BASE_URL}/fnb/special-slots`,
      update: (id: string) => `${BASE_URL}/fnb/special-slots/${id}`,
      delete: (id: string) => `${BASE_URL}/fnb/special-slots/${id}`,
    },
    dishes: {
      list: (locId: string) => buildLocationEndpoint('/fnb/dishes', locId),
      propertyDishes: (locId: string) => `${BASE_URL}/fnb/properties/${encodeURIComponent(locId)}/dishes`,
      create: `${BASE_URL}/fnb/dishes`,
      update: (id: string) => `${BASE_URL}/fnb/dishes/${id}`,
      delete: (id: string) => `${BASE_URL}/fnb/dishes/${id}`,
      master: `${BASE_URL}/fnb/dishes/master`,
    },
    menus: {
      list: (locId: string) => `${BASE_URL}/fnb/menus?locId=${encodeURIComponent(locId)}`,
      create: `${BASE_URL}/fnb/menus`,
    },
    dailyMenu: {
      get: (locId: string, date: string) =>
        `${BASE_URL}/fnb/daily-menu?locId=${encodeURIComponent(locId)}&date=${encodeURIComponent(date)}`,
      publish: `${BASE_URL}/fnb/daily-menu/publish`,
      updateItem: (id: string) => `${BASE_URL}/fnb/daily-menu/items/${id}`,
      deleteItem: (id: string) => `${BASE_URL}/fnb/daily-menu/items/${id}`,
    },
    residentOrders: {
      list: (params: string) => `${BASE_URL}/fnb/resident-orders?${params}`,
      updateStatus: (id: string) => `${BASE_URL}/fnb/resident-orders/${id}/status`,
      assignDelivery: (id: string) => `${BASE_URL}/fnb/resident-orders/${id}/assign-delivery`,
      completeDelivery: (id: string) => `${BASE_URL}/fnb/resident-orders/${id}/complete-delivery`,
    },
    staffEmployees: (locId: string) => buildLocationEndpoint('/fnb/staff-employees', locId),
    residentSubscriptions: {
      assign: `${BASE_URL}/fnb/resident-subscriptions/assign`,
      get: (residentId: string) => `${BASE_URL}/fnb/resident-subscriptions/resident/${residentId}`,
    },
    attendance: {
      getMembersAndFlats: (params: string) => `${BASE_URL}/fnb/attendance/members?${params}`,
      summary: (params: string) => `${BASE_URL}/fnb/attendance/summary?${params}`,
    },
    residentPackage: {
      get: (residentId: string) => `${BASE_URL}/fnb/resident-package/${residentId}`,
      assign: `${BASE_URL}/fnb/resident-package`,
      change: `${BASE_URL}/fnb/resident-package/change`,
      togglePause: (id: string) => `${BASE_URL}/fnb/resident-package/${id}/toggle-pause`,
    },
    globalMealSlots: `${BASE_URL}/fnb/global-meal-slots`,
  },

  globalServices: {
    listByLocation: `${BASE_URL}/location/:locationId/global-services`,
  },

  specializations: {
    list: `${BASE_URL}/specializations`,
    create: `${BASE_URL}/specializations`,
    getById: (id: string) => `${BASE_URL}/specializations/${id}`,
    update: (id: string) => `${BASE_URL}/specializations/${id}`,
    updateStatus: (id: string) => `${BASE_URL}/specializations/${id}/status`,
    delete: (id: string) => `${BASE_URL}/specializations/${id}`,
    doctors: (id: string) => `${BASE_URL}/specializations/${id}/doctors`,
    doctorSpecializations: (userId: string) => `${BASE_URL}/specializations/doctors/${userId}`,
  },

  amenities: {
    list: `${BASE_URL}/amenities`,
    create: `${BASE_URL}/amenities`,
    getById: (id: string) => `${BASE_URL}/amenities/${id}`,
    update: (id: string) => `${BASE_URL}/amenities/${id}`,
    updateStatus: (id: string) => `${BASE_URL}/amenities/${id}/status`,
    delete: (id: string) => `${BASE_URL}/amenities/${id}`,
  },

  /** Medical emergency tickets at one property (MEDICAL.EMERGENCY_TICKETS). */
  medicalTickets: {
    list: `${BASE_URL}/location/:locationId/medical-tickets`,
    alerts: `${BASE_URL}/location/:locationId/medical-tickets/alerts`,
    detail: `${BASE_URL}/location/:locationId/medical-tickets/:id`,
    assignees: `${BASE_URL}/location/:locationId/medical-tickets/:id/assignees`,
    assign: `${BASE_URL}/location/:locationId/medical-tickets/:id/assign`,
    cancel: `${BASE_URL}/location/:locationId/medical-tickets/:id/cancel`,
  },
  amenitySlots: {
    slotConfig: `${BASE_URL}/location/:locationId/amenities/:amenityId/slot-config`,
    slots: `${BASE_URL}/location/:locationId/amenities/:amenityId/slots`,
    bookings: `${BASE_URL}/location/:locationId/amenities/:amenityId/bookings`,
    /** Booking history across all amenities at the property. */
    allBookings: `${BASE_URL}/location/:locationId/amenities/bookings`,
    /** Amenities Staff check-ins and refused attempts at the property. */
    arrivals: `${BASE_URL}/location/:locationId/amenities/arrivals`,
    bookablePeople: `${BASE_URL}/location/:locationId/amenities/:amenityId/bookable-people`,
    booking: `${BASE_URL}/location/:locationId/amenities/:amenityId/bookings/:bookingId`,
    blocks: `${BASE_URL}/location/:locationId/amenities/:amenityId/blocks`,
    block: `${BASE_URL}/location/:locationId/amenities/:amenityId/blocks/:blockId`,
  },

  // Petty Cash & Expenses → Cash Log
  pettyCash: {
    summary: `${BASE_URL}/location/:locationId/petty-cash/summary`,
    departmentBalances: `${BASE_URL}/location/:locationId/petty-cash/department-balances`,
    analytics: `${BASE_URL}/location/:locationId/petty-cash/analytics`,
    analyticsExport: `${BASE_URL}/location/:locationId/petty-cash/analytics/export/xlsx`,
    entries: `${BASE_URL}/location/:locationId/petty-cash`,
    entry: `${BASE_URL}/location/:locationId/petty-cash/:id`,
    categories: `${BASE_URL}/location/:locationId/petty-cash/categories`,
    category: `${BASE_URL}/location/:locationId/petty-cash/categories/:categoryId`,
  },

  // Task Checklist: recurring checklists assigned to departments, admins, teams and staff
  taskChecklist: {
    checklists: `${BASE_URL}/location/:locationId/task-checklists/checklists`,
    checklist: `${BASE_URL}/location/:locationId/task-checklists/checklists/:id`,
    checklistStatus: `${BASE_URL}/location/:locationId/task-checklists/checklists/:id/status`,
    checklistAssignments: `${BASE_URL}/location/:locationId/task-checklists/checklists/:id/assignments`,
    assignment: `${BASE_URL}/location/:locationId/task-checklists/assignments/:assignmentId`,
    occurrences: `${BASE_URL}/location/:locationId/task-checklists/occurrences`,
    reviewItem: `${BASE_URL}/location/:locationId/task-checklists/occurrences/:id/items/:itemId/review`,
    upcoming: `${BASE_URL}/location/:locationId/task-checklists/upcoming`,
    myUpcoming: `${BASE_URL}/location/:locationId/task-checklists/upcoming/mine`,
    occurrence: `${BASE_URL}/location/:locationId/task-checklists/occurrences/:id`,
    start: `${BASE_URL}/location/:locationId/task-checklists/occurrences/:id/start`,
    progress: `${BASE_URL}/location/:locationId/task-checklists/occurrences/:id/progress`,
    complete: `${BASE_URL}/location/:locationId/task-checklists/occurrences/:id/complete`,
    reopen: `${BASE_URL}/location/:locationId/task-checklists/occurrences/:id/reopen`,
    handoff: `${BASE_URL}/location/:locationId/task-checklists/occurrences/:id/handoff`,
    handoffCandidates: `${BASE_URL}/location/:locationId/task-checklists/occurrences/:id/handoff-candidates`,
    superAdminDashboard: `${BASE_URL}/location/:locationId/task-checklists/dashboard/super-admin`,
    departmentDashboard: `${BASE_URL}/location/:locationId/task-checklists/dashboard/department`,
    scope: `${BASE_URL}/location/:locationId/task-checklists/scope`,
    superAdminAllocation: `${BASE_URL}/location/:locationId/task-checklists/dashboard/super-admin/allocation`,
    departmentAllocation: `${BASE_URL}/location/:locationId/task-checklists/dashboard/department/allocation`,
    dashboardExport: `${BASE_URL}/location/:locationId/task-checklists/dashboard/export/xlsx`,
  },

  // Petty Cash & Expenses → Approvals
  expenseApprovals: {
    list: `${BASE_URL}/location/:locationId/expense-approvals`,
    budgets: `${BASE_URL}/location/:locationId/expense-approvals/budgets`,
    request: `${BASE_URL}/location/:locationId/expense-approvals/:id`,
    approve: `${BASE_URL}/location/:locationId/expense-approvals/:id/approve`,
    reject: `${BASE_URL}/location/:locationId/expense-approvals/:id/reject`,
  },

  // Settings → Service Billing (Repair & Maintenance and Concierge tickets)
  serviceBilling: {
    rules: `${BASE_URL}/location/:locationId/service-billing/rules`,
    rule: `${BASE_URL}/location/:locationId/service-billing/rules/:ruleId`,
    history: `${BASE_URL}/location/:locationId/service-billing/history`,
  },

  // Petty Cash & Expenses → Expenses
  vendorPayments: {
    list: `${BASE_URL}/location/:locationId/vendor-payments`,
    options: `${BASE_URL}/location/:locationId/vendor-payments/options`,
    exportXlsx: `${BASE_URL}/location/:locationId/vendor-payments/export/xlsx`,
    record: `${BASE_URL}/location/:locationId/vendor-payments/:id`,
    documents: `${BASE_URL}/location/:locationId/vendor-payments/:id/documents`,
    document: `${BASE_URL}/location/:locationId/vendor-payments/:id/documents/:docId`,
    outsourced: (locationId: string) => `${BASE_URL}/location/${locationId}/vendor-payments/outsourced`,
    outsourcedPerson: (locationId: string, vendorUserId: string) =>
      `${BASE_URL}/location/${locationId}/vendor-payments/outsourced/${vendorUserId}`,
    payableBills: `${BASE_URL}/location/:locationId/vendor-payments/bills`,
    billPayments: `${BASE_URL}/location/:locationId/vendor-payments/bill-payments`,
    payablePurchaseOrders: `${BASE_URL}/location/:locationId/vendor-payments/purchase-orders`,
    purchaseOrderPayments: `${BASE_URL}/location/:locationId/vendor-payments/purchase-orders/:poId/payments`,
    poPayments: `${BASE_URL}/location/:locationId/vendor-payments/po-payments`,
    poPayment: `${BASE_URL}/location/:locationId/vendor-payments/po-payments/:paymentId`,
    payableAssetServices: `${BASE_URL}/location/:locationId/vendor-payments/asset-services`,
    assetServicePayments: `${BASE_URL}/location/:locationId/vendor-payments/asset-services/:serviceLogId/payments`,
    servicePayments: `${BASE_URL}/location/:locationId/vendor-payments/service-payments`,
    servicePayment: `${BASE_URL}/location/:locationId/vendor-payments/service-payments/:paymentId`,
  },

  vitalSettings: {
    list: `${BASE_URL}/vital-settings`,
    create: `${BASE_URL}/vital-settings`,
    getById: (id: string) => `${BASE_URL}/vital-settings/${id}`,
    update: (id: string) => `${BASE_URL}/vital-settings/${id}`,
    delete: (id: string) => `${BASE_URL}/vital-settings/${id}`,
  },

  incidentSopSteps: {
    list: `${BASE_URL}/incident-sop-steps`,
    create: `${BASE_URL}/incident-sop-steps`,
    reorder: `${BASE_URL}/incident-sop-steps/reorder`,
    update: (id: string) => `${BASE_URL}/incident-sop-steps/${id}`,
    delete: (id: string) => `${BASE_URL}/incident-sop-steps/${id}`,
  },

  labTestSettings: {
    list: `${BASE_URL}/lab-test-settings`,
    create: `${BASE_URL}/lab-test-settings`,
    getById: (id: string) => `${BASE_URL}/lab-test-settings/${id}`,
    update: (id: string) => `${BASE_URL}/lab-test-settings/${id}`,
    delete: (id: string) => `${BASE_URL}/lab-test-settings/${id}`,
  },

  activityCalendar: {
    get: `${BASE_URL}/location/:locationId/activity-calendar`,
  },

  eventManagement: {
    createVenue: `${BASE_URL}/location/:locationId/venues`,
    listVenues: `${BASE_URL}/location/:locationId/venues`,
    getVenueById: `${BASE_URL}/location/:locationId/venues/:venueId`,
    updateVenue: `${BASE_URL}/location/:locationId/venues/:venueId`,
    deleteVenue: `${BASE_URL}/location/:locationId/venues/:venueId`,
    createEvent: `${BASE_URL}/location/:locationId/events`,
    listEvents: `${BASE_URL}/location/:locationId/events`,
    getEventById: `${BASE_URL}/location/:locationId/events/:eventId`,
    updateEvent: `${BASE_URL}/location/:locationId/events/:eventId`,
    deleteEvent: `${BASE_URL}/location/:locationId/events/:eventId`,
    bulkDeleteEvents: `${BASE_URL}/location/:locationId/events/bulk`,
    getEventsCalendar: `${BASE_URL}/location/:locationId/events/calendar`,
    getEventRegistrations: `${BASE_URL}/location/:locationId/events/:eventId/registrations`,
    getEventCapacity: `${BASE_URL}/location/:locationId/events/:eventId/capacity`,
    updateRegistrationStatus: `${BASE_URL}/location/:locationId/events/:eventId/registrations/:registrationId/status`,
    checkVenueAvailability: `${BASE_URL}/location/:locationId/venues/availability`,
    listEventRequests: `${BASE_URL}/location/:locationId/event-requests`,
    getEventRequestById: `${BASE_URL}/location/:locationId/event-requests/:requestId`,
    scheduleEventRequestMeeting: `${BASE_URL}/location/:locationId/event-requests/:requestId/schedule-meeting`,
    confirmEventRequest: `${BASE_URL}/location/:locationId/event-requests/:requestId/confirm`,
    cancelEventRequest: `${BASE_URL}/location/:locationId/event-requests/:requestId/cancel`,
  },

  // Feedback & Advertisements
  advertisements: {
    list: `${BASE_URL}/location/:locationId/advertisements`,
    create: `${BASE_URL}/location/:locationId/advertisements`,
    detail: `${BASE_URL}/location/:locationId/advertisements/:id`,
    status: `${BASE_URL}/location/:locationId/advertisements/:id/status`,
  },

  feedbackForms: {
    list: `${BASE_URL}/location/:locationId/feedback-forms`,
    create: `${BASE_URL}/location/:locationId/feedback-forms`,
    recipientCount: `${BASE_URL}/location/:locationId/feedback-forms/recipient-count`,
    detail: `${BASE_URL}/location/:locationId/feedback-forms/:id`,
    send: `${BASE_URL}/location/:locationId/feedback-forms/:id/send`,
    responses: `${BASE_URL}/location/:locationId/feedback-forms/:id/responses`,
  },

  notifications: {
    list: `${BASE_URL}/notifications`,
    unreadCount: `${BASE_URL}/notifications/unread-count`,
    registerDevice: `${BASE_URL}/notifications/devices/register`,
    unregisterDevice: `${BASE_URL}/notifications/devices/unregister`,
    markRead: (id: string) => `${BASE_URL}/notifications/${id}/read`,
    markAllRead: `${BASE_URL}/notifications/read-all`,
    archive: (id: string) => `${BASE_URL}/notifications/${id}/archive`,
  },

  // Shift & Roster Management
  shiftRoster: {
    listShifts: `${BASE_URL}/location/:locationId/shifts`,
    createShift: `${BASE_URL}/location/:locationId/shifts`,
    updateShift: `${BASE_URL}/location/:locationId/shifts/:id`,
    deleteShift: `${BASE_URL}/location/:locationId/shifts/:id`,

    listEmployeeShifts: `${BASE_URL}/location/:locationId/employee-shifts`,
    exportEmployeeShifts: `${BASE_URL}/location/:locationId/employee-shifts/export`,
    createEmployeeShift: `${BASE_URL}/location/:locationId/employee-shifts`,
    bulkCreateEmployeeShifts: `${BASE_URL}/location/:locationId/employee-shifts/bulk`,
    deleteEmployeeShift: `${BASE_URL}/location/:locationId/employee-shifts/:employeeShiftId`,
    updateEmployeeShift: `${BASE_URL}/location/:locationId/employee-shifts/:employeeShiftId`,

    listShiftEmployeeDates: `${BASE_URL}/location/:locationId/shift-employee-dates`,
    createShiftEmployeeDate: `${BASE_URL}/location/:locationId/shift-employee-dates`,
    generateShiftEmployeeDates: `${BASE_URL}/location/:locationId/shift-employee-dates/generate`,
    bulkDeleteShiftEmployeeDates: `${BASE_URL}/location/:locationId/shift-employee-dates/bulk`,
    markDayOff: `${BASE_URL}/location/:locationId/shift-employee-dates/:dateId/day-off`,
    unmarkDayOff: `${BASE_URL}/location/:locationId/shift-employee-dates/:dateId/day-off`,
    coverShiftDate: `${BASE_URL}/location/:locationId/shift-employee-dates/:dateId/cover`,
    swapShiftDates: `${BASE_URL}/location/:locationId/shift-employee-dates/:dateId/swap`,

    listResidentPools: `${BASE_URL}/location/:locationId/shift-resident-pools`,
    employeeCareTeam: `${BASE_URL}/location/:locationId/shift-roster/employees/:employeeId/care-team`,
    employeeBusyElsewhere: `${BASE_URL}/location/:locationId/shift-roster/employees/:employeeId/busy-elsewhere`,
    createResidentPool: `${BASE_URL}/location/:locationId/shift-resident-pools`,
    deleteResidentPool: `${BASE_URL}/location/:locationId/shift-resident-pools/:poolId`,

    listAreas: `${BASE_URL}/location/:locationId/shift-roster/area`,
    createArea: `${BASE_URL}/location/:locationId/shift-roster/area`,
    updateArea: `${BASE_URL}/location/:locationId/shift-roster/area/update/:areaId`,
    deleteArea: `${BASE_URL}/location/:locationId/shift-roster/area/delete/:areaId`,
  },

  // Flat billing (Rely Assist model)
  billing: {
    units: `${BASE_URL}/billing/units`,
    invoiceData: (unitId: string) => `${BASE_URL}/billing/invoice/${unitId}`,
    unbilledServices: (unitId: string) => `${BASE_URL}/billing/unbilled-services/${unitId}`,
    createInvoice: (unitId: string) => `${BASE_URL}/billing/invoice/${unitId}`,
    updateInvoice: (invoiceId: string) => `${BASE_URL}/billing/invoice/${invoiceId}`,
    invoices: (unitId: string) => `${BASE_URL}/billing/invoices/${unitId}`,
    invoiceDetail: (invoiceId: string) => `${BASE_URL}/billing/invoice-detail/${invoiceId}`,
    receipts: (unitId: string) => `${BASE_URL}/billing/receipts/${unitId}`,
    recordPayment: (invoiceId: string) => `${BASE_URL}/billing/invoice/${invoiceId}/record-payment`,
    document: (invoiceId: string, type: 'INVOICE' | 'RECEIPT') =>
      `${BASE_URL}/billing/invoice/${invoiceId}/download/${type}`,
    attachments: `${BASE_URL}/billing/attachments`,
    miscItems: (unitId: string) => `${BASE_URL}/billing/misc-items/${unitId}`,
    createMiscItem: `${BASE_URL}/billing/misc-items`,
    deleteMiscItem: (itemId: string) => `${BASE_URL}/billing/misc-items/${itemId}`,
    taxSettings: `${BASE_URL}/billing/settings/tax`,
  },

  // Medical Management Endpoints (Care Tasks & Care Packages)
  medical: {
    careTasks: {
      list: `${BASE_URL}/medical/care-tasks`,
      getById: (id: string) => `${BASE_URL}/medical/care-tasks/${id}`,
      create: `${BASE_URL}/medical/care-tasks`,
      update: (id: string) => `${BASE_URL}/medical/care-tasks/${id}`,
      delete: (id: string) => `${BASE_URL}/medical/care-tasks/${id}`,
    },
    carePackages: {
      list: `${BASE_URL}/medical/care-packages`,
      getById: (id: string) => `${BASE_URL}/medical/care-packages/${id}`,
      create: `${BASE_URL}/medical/care-packages`,
      update: (id: string) => `${BASE_URL}/medical/care-packages/${id}`,
      delete: (id: string) => `${BASE_URL}/medical/care-packages/${id}`,
    },
    packageSubscriptions: {
      list: `${BASE_URL}/medical/subscriptions`,
      getById: (id: string) => `${BASE_URL}/medical/subscriptions/${id}`,
      changePackage: (id: string) => `${BASE_URL}/medical/subscriptions/${id}/change-package`,
      updateStatus: (id: string) => `${BASE_URL}/medical/subscriptions/${id}/status`,
      renew: (id: string) => `${BASE_URL}/medical/subscriptions/${id}/renew`,
    },
    assignments: {
      list: `${BASE_URL}/medical/assignments`,
      create: `${BASE_URL}/medical/assignments`,
      getById: (id: string) => `${BASE_URL}/medical/assignments/${id}`,
      update: (id: string) => `${BASE_URL}/medical/assignments/${id}`,
      delete: (id: string) => `${BASE_URL}/medical/assignments/${id}`,
      complete: (id: string) => `${BASE_URL}/medical/assignments/${id}/complete`,
      stop: (id: string) => `${BASE_URL}/medical/assignments/${id}/stop`,
      cancel: (id: string) => `${BASE_URL}/medical/assignments/${id}/cancel`,
      completions: `${BASE_URL}/medical/completions`,
    },
    appointments: {
      ensureShiftDate: `${BASE_URL}/location/:locationId/medical/appointments/shift-dates/ensure`,
      shiftDate: `${BASE_URL}/location/:locationId/medical/appointments/shift-dates/:shiftEmployeeDateId`,
      capacity: `${BASE_URL}/location/:locationId/medical/appointments/shift-dates/:shiftEmployeeDateId/capacity`,
      bookings: `${BASE_URL}/location/:locationId/medical/appointments/shift-dates/:shiftEmployeeDateId/bookings`,
      book: `${BASE_URL}/location/:locationId/medical/appointments/shift-dates/:shiftEmployeeDateId/bookings`,
      updateStatus: `${BASE_URL}/location/:locationId/medical/appointments/bookings/:appointmentId/status`,
    },
  },
}

export const INVENTORY_ENDPOINTS = {
  list: (kind: 'categories' | 'vendors' | 'items') => `/inventory/${kind}`,
  detail: (kind: 'categories' | 'vendors' | 'items', id: string) => `/inventory/${kind}/${id}`,
  locations: (kind: 'categories' | 'vendors' | 'items', id: string) => `/inventory/${kind}/${id}/locations`,
  itemVendors: (id: string) => `/inventory/items/${id}/vendors`,
  fields: (categoryId: string) => `/inventory/categories/${categoryId}/fields`,
  field: (categoryId: string, id: string) => `/inventory/categories/${categoryId}/fields/${id}`,
  packageOptions: '/inventory/package-options',
  categoryImage: '/inventory/category-image',
}
