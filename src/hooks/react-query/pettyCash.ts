import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  createPettyCashCategoryAPI,
  createPettyCashEntryAPI,
  deletePettyCashCategoryAPI,
  deletePettyCashEntryAPI,
  exportPettyCashAnalyticsAPI,
  getPettyCashAnalyticsAPI,
  getPettyCashCategoriesAPI,
  getPettyCashDepartmentBalancesAPI,
  getPettyCashEntriesAPI,
  getPettyCashSummaryAPI,
  updatePettyCashCategoryAPI,
  updatePettyCashEntryAPI,
} from '@/lib/services/pettyCashService'
import {
  isApprovalRequired,
  toastApprovalRequested,
  useInvalidateExpenseData,
} from '@/hooks/react-query/expenseApproval'
import { useLocationStore } from '@/lib/stores/locationStore'
import type {
  PettyCashAnalyticsParams,
  PettyCashCategoryInput,
  PettyCashEntryInput,
  PettyCashQueryParams,
} from '@/lib/types/pettyCash'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

const errorMessage = (error: ApiError, fallback: string) => error?.response?.data?.message || error.message || fallback

const useLocationId = () => useLocationStore((s) => s.selectedLocationId)

const KEYS = {
  summary: 'petty-cash-summary',
  entries: 'petty-cash-entries',
  categories: 'petty-cash-categories',
} as const

export const usePettyCashSummary = () => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.summary, locationId],
    queryFn: () => getPettyCashSummaryAPI(locationId!),
    enabled: !!locationId,
  })
}

/** "Balance by department", one page at a time: the next page is fetched as the list is scrolled. */
export const usePettyCashDepartmentBalances = (limit = 8) => {
  const locationId = useLocationId()
  return useInfiniteQuery({
    // Under the summary's key, so an entry change refreshes the departments with the totals.
    queryKey: [KEYS.summary, 'departments', locationId, limit],
    queryFn: ({ pageParam }) => getPettyCashDepartmentBalancesAPI(locationId!, pageParam, limit),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.data.pagination.hasMore ? last.data.pagination.page + 1 : undefined),
    enabled: !!locationId,
  })
}

/** The Analytics tab. Under the summary's key, so entry and vendor payment changes refresh it with the totals. */
export const usePettyCashAnalytics = (params?: PettyCashAnalyticsParams) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.summary, 'analytics', locationId, params],
    queryFn: () => getPettyCashAnalyticsAPI(locationId!, params),
    enabled: !!locationId,
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[2] === locationId ? keepPreviousData(prev) : undefined),
  })
}

/** Downloads the Analytics tab for a period as an .xlsx file. */
export const useExportPettyCashAnalytics = () => {
  const locationId = useLocationId()
  return useMutation({
    mutationFn: async (params?: PettyCashAnalyticsParams) => {
      const blob = await exportPettyCashAnalyticsAPI(locationId!, params)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `department-analytics-${new Date().toISOString().slice(0, 10)}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    },
    onSuccess: () => toast.success('Export downloaded'),
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to export analytics')),
  })
}

export const usePettyCashEntries = (params?: PettyCashQueryParams) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.entries, locationId, params],
    queryFn: () => getPettyCashEntriesAPI(locationId!, params),
    enabled: !!locationId,
    // Keep the last page on screen while the next loads, but never another property's.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === locationId ? keepPreviousData(prev) : undefined),
  })
}

export const usePettyCashCategories = () => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.categories, locationId],
    queryFn: () => getPettyCashCategoriesAPI(locationId!),
    enabled: !!locationId,
  })
}

/** Entry changes move the summary cards and the log together. */
const useInvalidateLedger = () => {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: [KEYS.summary] })
    queryClient.invalidateQueries({ queryKey: [KEYS.entries] })
    // The balances a ticket's outsourced person can be paid from.
    queryClient.invalidateQueries({ queryKey: ['ticket-settlement'] })
    // The categories carry their balances.
    queryClient.invalidateQueries({ queryKey: [KEYS.categories] })
  }
}

export const useCreatePettyCashEntry = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateLedger()
  const invalidateExpenses = useInvalidateExpenseData()
  return useMutation({
    mutationFn: (input: PettyCashEntryInput) => createPettyCashEntryAPI(locationId!, input),
    onSuccess: (data) => {
      // Over a department's limit or available budget: held for approval, nothing is recorded yet.
      if (isApprovalRequired(data)) {
        invalidateExpenses()
        toastApprovalRequested(data.message)
        return
      }
      invalidate()
      toast.success('Money added')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to add the money')),
  })
}

export const useUpdatePettyCashEntry = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateLedger()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<PettyCashEntryInput> }) =>
      updatePettyCashEntryAPI(locationId!, id, input),
    onSuccess: (data) => {
      invalidate()
      toast.success(data.message || 'Petty cash entry updated successfully')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to update petty cash entry')),
  })
}

export const useDeletePettyCashEntry = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateLedger()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => deletePettyCashEntryAPI(locationId!, id, reason),
    onSuccess: (data) => {
      invalidate()
      toast.success(data.message || 'Petty cash entry deleted successfully')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to delete petty cash entry')),
  })
}

/** Category writes return the refreshed list; the summary's category cards follow the entries, not these. */
const useCategoryMutationHandlers = (successFallback: string, errorFallback: string) => {
  const queryClient = useQueryClient()
  return {
    onSuccess: (data: { message?: string }) => {
      queryClient.invalidateQueries({ queryKey: [KEYS.categories] })
      toast.success(data.message || successFallback)
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, errorFallback)),
  }
}

export const useCreatePettyCashCategory = () => {
  const locationId = useLocationId()
  return useMutation({
    mutationFn: (input: PettyCashCategoryInput) => createPettyCashCategoryAPI(locationId!, input),
    ...useCategoryMutationHandlers('Petty cash category created successfully', 'Failed to create petty cash category'),
  })
}

export const useUpdatePettyCashCategory = () => {
  const locationId = useLocationId()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: PettyCashCategoryInput }) =>
      updatePettyCashCategoryAPI(locationId!, id, input),
    ...useCategoryMutationHandlers('Petty cash category updated successfully', 'Failed to update petty cash category'),
  })
}

export const useDeletePettyCashCategory = () => {
  const locationId = useLocationId()
  return useMutation({
    mutationFn: (id: string) => deletePettyCashCategoryAPI(locationId!, id),
    ...useCategoryMutationHandlers('Petty cash category deleted successfully', 'Failed to delete petty cash category'),
  })
}
