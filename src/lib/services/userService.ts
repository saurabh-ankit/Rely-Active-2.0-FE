import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  CreateUserPayload,
  CrmReportingManager,
  CrmUserOptionsResponse,
  UpdateUserPayload,
  UserItem,
} from '@/lib/types'
import type {
  EmployeeActivityParams,
  EmployeeActivityRecordsPage,
  EmployeeActivitySummary,
  WorkLogPage,
} from '@/lib/types/employeeActivity'

export const getUsersAPI = async (
  locationId?: string | null,
  search?: string,
  includeSuperAdmins = false,
  limit?: number,
): Promise<UserItem[]> => {
  const params: Record<string, string> = {}
  const headers: Record<string, string> = {}

  if (locationId) {
    params.locationId = locationId
  } else if (locationId === null) {
    params.allLocations = 'true'
    headers['x-location-id'] = ''
    headers['x-property-id'] = ''
  }

  if (search && search.trim()) params.search = search.trim()
  if (limit) params.limit = String(limit)
  // Super admins are returned only for the global settings employee list (and only to super admins).
  if (includeSuperAdmins && locationId === null) params.includeSuperAdmins = 'true'

  const response = await api.get(API_ENDPOINTS.user.getUsers, {
    params: Object.keys(params).length > 0 ? params : undefined,
    headers: Object.keys(headers).length > 0 ? headers : undefined,
  })
  return response.data?.data || response.data
}

/** Fetch users filtered by one or more role codes (e.g. ['DOCTOR', 'NURSE']) */
export const getUsersByRoleAPI = async (roleCodes: string[], locationId?: string | null): Promise<UserItem[]> => {
  const params: Record<string, string> = { roleCodes: roleCodes.join(',') }
  if (locationId) params.locationId = locationId
  const response = await api.get(API_ENDPOINTS.user.getUsers, { params })
  return response.data?.data || response.data
}

export const getUserByIdAPI = async (id: string): Promise<UserItem> => {
  const response = await api.get(API_ENDPOINTS.user.getUserById(id))
  return response.data?.data || response.data
}

export const createUserAPI = async (payload: CreateUserPayload): Promise<UserItem> => {
  const response = await api.post(API_ENDPOINTS.user.createUser, payload)
  return response.data?.data || response.data
}

export const updateUserAPI = async (id: string, payload: UpdateUserPayload): Promise<UserItem> => {
  console.log('[FE updateUserAPI] Target User ID:', id)
  console.log('[FE updateUserAPI] Sending payload:', payload)
  const response = await api.put(API_ENDPOINTS.user.updateUser(id), payload)
  console.log('[FE updateUserAPI] Received response:', response.data)
  return response.data?.data || response.data
}

export const getUserAccessiblePropertiesAPI = async (): Promise<Array<{ id: string; property_name: string }>> => {
  const response = await api.get(API_ENDPOINTS.user.getAccessibleProperties)
  return response.data?.data || response.data
}

export const getCrmReportingManagersAPI = async (params?: {
  crmRole?: string | null
  excludeUserId?: string
}): Promise<CrmReportingManager[]> => {
  const query: Record<string, string> = {}
  if (params?.crmRole) query.crmRole = params.crmRole
  if (params?.excludeUserId) query.excludeUserId = params.excludeUserId
  const response = await api.get(API_ENDPOINTS.user.crmReportingManagers, {
    params: Object.keys(query).length > 0 ? query : undefined,
  })
  return response.data?.data || []
}

export const getCrmUserOptionsAPI = async (params?: {
  crmRole?: string | null
  excludeUserId?: string
}): Promise<CrmUserOptionsResponse> => {
  const query: Record<string, string> = {}
  if (params?.crmRole) query.crmRole = params.crmRole
  if (params?.excludeUserId) query.excludeUserId = params.excludeUserId
  const response = await api.get(API_ENDPOINTS.user.crmOptions, {
    params: Object.keys(query).length > 0 ? query : undefined,
  })
  return (
    response.data?.data || {
      departmentId: '',
      jobCategories: [],
      reportingManagers: [],
    }
  )
}

const activityQuery = ({ locId, ...rest }: EmployeeActivityParams) => ({
  ...rest,
  ...(locId ? { locationId: locId } : {}),
})

export const getEmployeeActivitySummaryAPI = async (
  id: string,
  params: EmployeeActivityParams,
): Promise<EmployeeActivitySummary> => {
  const response = await api.get(API_ENDPOINTS.user.activitySummary(id), { params: activityQuery(params) })
  return response.data?.data
}

export const getEmployeeActivityRecordsAPI = async (
  id: string,
  params: EmployeeActivityParams,
): Promise<EmployeeActivityRecordsPage> => {
  const response = await api.get(API_ENDPOINTS.user.activityRecords(id), { params: activityQuery(params) })
  return response.data?.data
}

export const getEmployeeWorkLogAPI = async (id: string, params: EmployeeActivityParams): Promise<WorkLogPage> => {
  const response = await api.get(API_ENDPOINTS.user.activityWorkLog(id), { params: activityQuery(params) })
  return response.data?.data
}

export const updateUserPropertiesAPI = async (userId: string, propertyIds: string[]) => {
  const response = await api.put(API_ENDPOINTS.user.updateProperties(userId), { propertyIds })
  return response.data?.data || response.data
}

export const assignUserRoleAPI = async (
  userId: string,
  payload: { roleCode: string; companyId?: string; locationId?: string; departmentId?: string },
) => {
  const response = await api.post(API_ENDPOINTS.user.assignRole(userId), payload)
  return response.data?.data || response.data
}

export const updateUserPermissionsAPI = async (userId: string, permissionIds: string[]) => {
  const response = await api.put(API_ENDPOINTS.user.updatePermissions(userId), { permissionIds })
  return response.data?.data || response.data
}
