import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  approveExpenseAPI,
  getExpenseApprovalAPI,
  getExpenseApprovalsAPI,
  getExpenseBudgetsAPI,
  rejectExpenseAPI,
} from '@/lib/services/expenseApprovalService'
import { useLocationStore } from '@/lib/stores/locationStore'
import type { ApprovalRequiredResult, ExpenseApprovalQueryParams } from '@/lib/types/expenseApproval'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

const errorMessage = (error: ApiError, fallback: string) => error?.response?.data?.message || error.message || fallback

const useLocationId = () => useLocationStore((s) => s.selectedLocationId)

export const EXPENSE_APPROVAL_KEYS = {
  all: ['expense-approvals'] as const,
  budgets: 'expense-budgets',
} as const

/** A save that was not recorded because it needs approval (the server answers 202 with the request). */
export const isApprovalRequired = (
  body: { data?: unknown } | undefined,
): body is { data: ApprovalRequiredResult; message?: string } =>
  !!body &&
  typeof body.data === 'object' &&
  body.data !== null &&
  (body.data as { approvalRequired?: boolean }).approvalRequired === true

/** Tells the person their expense was sent for approval (it is not recorded yet). */
export const toastApprovalRequested = (message?: string) =>
  toast.info(message || 'Sent for approval. It is recorded once your approver accepts it.', { duration: 8000 })

export const useExpenseApprovals = (params: ExpenseApprovalQueryParams, enabled = true) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [...EXPENSE_APPROVAL_KEYS.all, 'list', locationId, params],
    queryFn: () => getExpenseApprovalsAPI(locationId!, params),
    enabled: !!locationId && enabled,
    placeholderData: keepPreviousData,
    // A new request or a decision can come from someone else, so the list keeps itself fresh.
    refetchInterval: 60_000,
  })
}

/** One request with the expense as it was entered. */
export const useExpenseApproval = (id: string | null) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [...EXPENSE_APPROVAL_KEYS.all, 'one', locationId, id],
    queryFn: () => getExpenseApprovalAPI(locationId!, id!),
    enabled: !!locationId && !!id,
  })
}

/** Each department's limit and available amount at the property (for the warning on the entry forms). */
export const useExpenseBudgets = (enabled = true) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [EXPENSE_APPROVAL_KEYS.budgets, locationId],
    queryFn: () => getExpenseBudgetsAPI(locationId!),
    enabled: !!locationId && enabled,
    staleTime: 30_000,
  })
}

/** An approval records an expense and moves the budget, so the ledger, the register and the budgets refresh too. */
export const useInvalidateExpenseData = () => {
  const queryClient = useQueryClient()
  return () => {
    for (const key of [
      EXPENSE_APPROVAL_KEYS.all,
      [EXPENSE_APPROVAL_KEYS.budgets],
      ['petty-cash-summary'],
      ['petty-cash-entries'],
      ['vendor-payments'],
      ['department-budgets'],
      ['ticket-settlement'],
      ['vendor-ledger'],
    ]) {
      queryClient.invalidateQueries({ queryKey: key })
    }
  }
}

export const useApproveExpense = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateExpenseData()
  return useMutation({
    mutationFn: (id: string) => approveExpenseAPI(locationId!, id),
    onSuccess: (data) => {
      invalidate()
      toast.success(data.message || 'Expense approved and recorded')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not approve the expense')),
  })
}

export const useRejectExpense = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateExpenseData()
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => rejectExpenseAPI(locationId!, id, note),
    onSuccess: (data) => {
      invalidate()
      toast.success(data.message || 'Expense rejected')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not reject the expense')),
  })
}
