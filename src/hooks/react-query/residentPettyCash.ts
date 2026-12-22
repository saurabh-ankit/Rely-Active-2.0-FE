import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  createResidentPettyCashEntryAPI,
  deleteResidentPettyCashEntryAPI,
  exportResidentPettyCashAPI,
  getResidentPettyCashEntriesAPI,
  getResidentPettyCashSummaryAPI,
  updateResidentPettyCashEntryAPI,
} from '@/lib/services/residentPettyCashService'
import type { ResidentPettyCashEntryInput, ResidentPettyCashQueryParams } from '@/lib/types/residentPettyCash'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

const errorMessage = (error: ApiError, fallback: string) => error?.response?.data?.message || error.message || fallback

const KEYS = {
  summary: 'resident-petty-cash-summary',
  entries: 'resident-petty-cash-entries',
} as const

export const useResidentPettyCashSummary = (residentId: string, enabled = true) =>
  useQuery({
    queryKey: [KEYS.summary, residentId],
    queryFn: () => getResidentPettyCashSummaryAPI(residentId),
    enabled: enabled && !!residentId,
  })

export const useResidentPettyCashEntries = (
  residentId: string,
  params?: ResidentPettyCashQueryParams,
  enabled = true,
) =>
  useQuery({
    queryKey: [KEYS.entries, residentId, params],
    queryFn: () => getResidentPettyCashEntriesAPI(residentId, params),
    enabled: enabled && !!residentId,
    // Keep the last page on screen while the next loads, but never another resident's.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === residentId ? keepPreviousData(prev) : undefined),
  })

/** Entry changes move the summary cards and the table together. */
const useInvalidateLedger = (residentId: string) => {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: [KEYS.summary, residentId] })
    queryClient.invalidateQueries({ queryKey: [KEYS.entries, residentId] })
  }
}

export const useCreateResidentPettyCashEntry = (residentId: string) => {
  const invalidate = useInvalidateLedger(residentId)
  return useMutation({
    mutationFn: (input: ResidentPettyCashEntryInput) => createResidentPettyCashEntryAPI(residentId, input),
    onSuccess: (data) => {
      invalidate()
      toast.success(data.message || 'Petty cash entry added')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to add the petty cash entry')),
  })
}

export const useUpdateResidentPettyCashEntry = (residentId: string) => {
  const invalidate = useInvalidateLedger(residentId)
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<ResidentPettyCashEntryInput> }) =>
      updateResidentPettyCashEntryAPI(residentId, id, input),
    onSuccess: (data) => {
      invalidate()
      toast.success(data.message || 'Petty cash entry updated')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to update the petty cash entry')),
  })
}

export const useDeleteResidentPettyCashEntry = (residentId: string) => {
  const invalidate = useInvalidateLedger(residentId)
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      deleteResidentPettyCashEntryAPI(residentId, id, reason),
    onSuccess: (data) => {
      invalidate()
      toast.success(data.message || 'Petty cash entry deleted')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to delete the petty cash entry')),
  })
}

/** Downloads the statement (PDF) for the filters given. */
export const useExportResidentPettyCash = (residentId: string) =>
  useMutation({
    mutationFn: async (params?: ResidentPettyCashQueryParams) => {
      const blob = await exportResidentPettyCashAPI(residentId, params)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `petty-cash-statement-${new Date().toISOString().slice(0, 10)}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    },
    onSuccess: () => toast.success('Statement downloaded'),
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to export the statement')),
  })
