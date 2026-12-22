import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  changeDepartmentFundsAPI,
  getDepartmentBudgetAPI,
  getDepartmentBudgetTransactionsAPI,
  getLocationBudgetsAPI,
  saveDepartmentBudgetAPI,
} from '@/lib/services/departmentBudgetService'

export const DEPARTMENT_BUDGET_KEYS = {
  all: ['department-budgets'] as const,
  location: (locationId?: string | null) => ['department-budgets', 'location', locationId] as const,
  one: (departmentId?: string | null, locationId?: string | null) =>
    ['department-budgets', 'one', departmentId, locationId] as const,
  transactions: (departmentId?: string | null, locationId?: string | null, page?: number) =>
    ['department-budgets', 'transactions', departmentId, locationId, page] as const,
}

/** Every department's budget at a property, for the Departments table. */
export const useLocationBudgetsQuery = (locationId?: string | null) =>
  useQuery({
    queryKey: DEPARTMENT_BUDGET_KEYS.location(locationId),
    queryFn: () => getLocationBudgetsAPI(locationId as string),
    enabled: !!locationId,
  })

export const useDepartmentBudgetQuery = (departmentId?: string | null, locationId?: string | null) =>
  useQuery({
    queryKey: DEPARTMENT_BUDGET_KEYS.one(departmentId, locationId),
    queryFn: () => getDepartmentBudgetAPI(departmentId as string, locationId as string),
    enabled: !!departmentId && !!locationId,
  })

export const useDepartmentBudgetTransactionsQuery = (
  departmentId?: string | null,
  locationId?: string | null,
  page = 1,
) =>
  useQuery({
    queryKey: DEPARTMENT_BUDGET_KEYS.transactions(departmentId, locationId, page),
    queryFn: () => getDepartmentBudgetTransactionsAPI(departmentId as string, locationId as string, page),
    enabled: !!departmentId && !!locationId,
    placeholderData: keepPreviousData,
  })

/** Saving a limit or moving money changes the table, the dialog and the ledger, so all refresh. */
const useInvalidateBudgets = () => {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: DEPARTMENT_BUDGET_KEYS.all })
}

export const useSaveDepartmentBudgetMutation = () => {
  const invalidate = useInvalidateBudgets()
  return useMutation({ mutationFn: saveDepartmentBudgetAPI, onSuccess: invalidate })
}

export const useChangeDepartmentFundsMutation = () => {
  const invalidate = useInvalidateBudgets()
  return useMutation({ mutationFn: changeDepartmentFundsAPI, onSuccess: invalidate })
}
