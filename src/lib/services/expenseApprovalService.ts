import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  ExpenseApprovalQueryParams,
  ExpenseApprovalRequest,
  ExpenseApprovalsPage,
  ExpenseBudgetInfo,
} from '@/lib/types/expenseApproval'

type ApiResponse<T> = { success: boolean; message?: string; data: T }

const fill = (url: string, locationId: string, id?: string) =>
  url.replace(':locationId', locationId).replace(':id', id ?? '')

export const getExpenseApprovalsAPI = async (locationId: string, params: ExpenseApprovalQueryParams) => {
  const response = await api.get<ApiResponse<ExpenseApprovalsPage>>(
    fill(API_ENDPOINTS.expenseApprovals.list, locationId),
    { params },
  )
  return response.data.data
}

export const getExpenseApprovalAPI = async (locationId: string, id: string) => {
  const response = await api.get<ApiResponse<ExpenseApprovalRequest>>(
    fill(API_ENDPOINTS.expenseApprovals.request, locationId, id),
  )
  return response.data.data
}

export const getExpenseBudgetsAPI = async (locationId: string) => {
  const response = await api.get<ApiResponse<ExpenseBudgetInfo[]>>(
    fill(API_ENDPOINTS.expenseApprovals.budgets, locationId),
  )
  return response.data.data
}

export const approveExpenseAPI = async (locationId: string, id: string) => {
  const response = await api.post<ApiResponse<ExpenseApprovalRequest>>(
    fill(API_ENDPOINTS.expenseApprovals.approve, locationId, id),
  )
  return response.data
}

export const rejectExpenseAPI = async (locationId: string, id: string, note: string) => {
  const response = await api.post<ApiResponse<ExpenseApprovalRequest>>(
    fill(API_ENDPOINTS.expenseApprovals.reject, locationId, id),
    { note },
  )
  return response.data
}
