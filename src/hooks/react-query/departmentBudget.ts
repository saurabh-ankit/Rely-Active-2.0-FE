import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getDepartmentBudgetAPI,
  getLocationBudgetsAPI,
  saveDepartmentBudgetAPI,
} from '@/lib/services/departmentBudgetService'

export const DEPARTMENT_BUDGET_KEYS = {
  all: ['department-budgets'] as const,
  location: (locationId?: string | null) => ['department-budgets', 'location', locationId] as const,
  one: (departmentId?: string | null, locationId?: string | null) =>
    ['department-budgets', 'one', departmentId, locationId] as const,
}

/** Every department's rules at a property, with what each has available, for the Departments table. */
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

/** Saving a limit changes the table and the dialog, so both refresh. */
const useInvalidateBudgets = () => {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: DEPARTMENT_BUDGET_KEYS.all })
}

export const useSaveDepartmentBudgetMutation = () => {
  const invalidate = useInvalidateBudgets()
  return useMutation({ mutationFn: saveDepartmentBudgetAPI, onSuccess: invalidate })
}
