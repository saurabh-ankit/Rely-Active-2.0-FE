import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  BudgetTransactionsPage,
  ChangeDepartmentFundsInput,
  DepartmentBudget,
  DepartmentBudgetSummary,
  SaveDepartmentBudgetInput,
} from '@/lib/types/departmentBudget'

const unwrap = <T>(response: { data?: { data?: T } }): T => (response.data?.data ?? response.data) as T

/** Every department's budget at a property. */
export const getLocationBudgetsAPI = async (locationId: string): Promise<DepartmentBudgetSummary[]> =>
  unwrap(await api.get(API_ENDPOINTS.rbac.departmentBudgets, { params: { locationId } }))

export const getDepartmentBudgetAPI = async (departmentId: string, locationId: string): Promise<DepartmentBudget> =>
  unwrap(await api.get(API_ENDPOINTS.rbac.departmentBudget(departmentId), { params: { locationId } }))

export const saveDepartmentBudgetAPI = async ({
  departmentId,
  ...body
}: SaveDepartmentBudgetInput): Promise<DepartmentBudget> =>
  unwrap(await api.put(API_ENDPOINTS.rbac.departmentBudget(departmentId), body))

export const changeDepartmentFundsAPI = async ({
  departmentId,
  ...body
}: ChangeDepartmentFundsInput): Promise<DepartmentBudget> =>
  unwrap(await api.post(API_ENDPOINTS.rbac.departmentBudgetFunds(departmentId), body))

export const getDepartmentBudgetTransactionsAPI = async (
  departmentId: string,
  locationId: string,
  page: number,
  limit = 10,
): Promise<BudgetTransactionsPage> =>
  unwrap(
    await api.get(API_ENDPOINTS.rbac.departmentBudgetTransactions(departmentId), {
      params: { locationId, page, limit },
    }),
  )
