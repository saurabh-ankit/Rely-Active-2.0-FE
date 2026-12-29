import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type { DepartmentBudget, SaveDepartmentBudgetInput } from '@/lib/types/departmentBudget'

const unwrap = <T>(response: { data?: { data?: T } }): T => (response.data?.data ?? response.data) as T

export const getDepartmentBudgetAPI = async (departmentId: string, locationId: string): Promise<DepartmentBudget> =>
  unwrap(await api.get(API_ENDPOINTS.rbac.departmentBudget(departmentId), { params: { locationId } }))

export const saveDepartmentBudgetAPI = async ({
  departmentId,
  ...body
}: SaveDepartmentBudgetInput): Promise<DepartmentBudget> =>
  unwrap(await api.put(API_ENDPOINTS.rbac.departmentBudget(departmentId), body))
