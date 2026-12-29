import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getDepartmentBudgetAPI, saveDepartmentBudgetAPI } from '@/lib/services/departmentBudgetService'
import { EXPENSE_APPROVAL_KEYS } from './expenseApproval'

export const DEPARTMENT_BUDGET_KEYS = {
  all: ['department-budgets'] as const,
  one: (departmentId?: string | null, locationId?: string | null) =>
    ['department-budgets', 'one', departmentId, locationId] as const,
}

export const useDepartmentBudgetQuery = (departmentId?: string | null, locationId?: string | null) =>
  useQuery({
    queryKey: DEPARTMENT_BUDGET_KEYS.one(departmentId, locationId),
    queryFn: () => getDepartmentBudgetAPI(departmentId as string, locationId as string),
    enabled: !!departmentId && !!locationId,
  })

/** Saving a limit changes the department details and the dialog, so both refresh. */
const useInvalidateBudgets = () => {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: DEPARTMENT_BUDGET_KEYS.all })
    // The department cards and the payment forms read the limits from here.
    void queryClient.invalidateQueries({ queryKey: [EXPENSE_APPROVAL_KEYS.budgets] })
  }
}

export const useSaveDepartmentBudgetMutation = () => {
  const invalidate = useInvalidateBudgets()
  return useMutation({ mutationFn: saveDepartmentBudgetAPI, onSuccess: invalidate })
}
