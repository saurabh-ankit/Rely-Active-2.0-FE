import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { parseClinicalSubject } from '@/lib/clinicalSubject'
import { hospitalizationService } from '@/lib/services/hospitalizationService'
import type { CreateHospitalizationRequestPayload, HospitalizationRequest } from '@/lib/types/hospitalization'
import { MEDICAL_KEYS } from './medical'
import { RESIDENT_KEYS } from './resident'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

const errorMessage = (error: ApiError, fallback: string) => error?.response?.data?.message || error?.message || fallback

export const HOSPITALIZATION_KEYS = {
  active: (residentId?: string) => ['residents', 'hospitalization', 'active', residentId] as const,
  request: (residentId?: string, requestId?: string) =>
    ['residents', 'hospitalization', 'request', residentId, requestId] as const,
  history: (residentId?: string) => ['residents', 'hospitalization', 'history', residentId] as const,
}

export const useActiveHospitalizationQuery = (residentId?: string, enabled = true) =>
  useQuery<HospitalizationRequest | null>({
    queryKey: HOSPITALIZATION_KEYS.active(residentId),
    queryFn: () => hospitalizationService.getActiveRequest(residentId!),
    enabled: enabled && !!residentId,
    // A doctor approves from the mobile app, so poll while the request is still waiting.
    refetchInterval: (query) => (query.state.data?.status === 'pending_doctor_review' ? 30_000 : false),
  })

export const useHospitalizationRequestQuery = (residentId?: string, requestId?: string | null) =>
  useQuery<HospitalizationRequest>({
    queryKey: HOSPITALIZATION_KEYS.request(residentId, requestId ?? undefined),
    queryFn: () => hospitalizationService.getRequest(residentId!, requestId!),
    enabled: !!residentId && !!requestId,
  })

export const useHospitalizationHistoryQuery = (residentId?: string, enabled = true) =>
  useQuery<HospitalizationRequest[]>({
    queryKey: HOSPITALIZATION_KEYS.history(residentId),
    queryFn: () => hospitalizationService.getHistory(residentId!),
    enabled: enabled && !!residentId,
  })

/** Refresh everything that depends on a resident's hospitalization state. */
const useInvalidateHospitalization = (residentId: string) => {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['residents', 'hospitalization'] })
    void queryClient.invalidateQueries({ queryKey: MEDICAL_KEYS.assignments.all })
    void queryClient.invalidateQueries({ queryKey: RESIDENT_KEYS.byId(parseClinicalSubject(residentId).residentId) })
    void queryClient.invalidateQueries({ queryKey: ['residents', 'timeline', residentId] })
  }
}

export const useCreateHospitalizationRequestMutation = (residentId: string) => {
  const invalidate = useInvalidateHospitalization(residentId)
  return useMutation({
    mutationFn: (payload: CreateHospitalizationRequestPayload) =>
      hospitalizationService.createRequest(residentId, payload),
    onSuccess: (data) => {
      invalidate()
      toast.success(data?.message || 'Hospitalization request created')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to create hospitalization request')),
  })
}

export const useSaveHospitalizationNoteMutation = (residentId: string, requestId: string) => {
  const invalidate = useInvalidateHospitalization(residentId)
  return useMutation({
    mutationFn: (data: FormData) => hospitalizationService.saveNote(residentId, requestId, data),
    onSuccess: invalidate,
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to save hospitalization note')),
  })
}

export const useSubmitHospitalizationNoteMutation = (residentId: string, requestId: string) => {
  const invalidate = useInvalidateHospitalization(residentId)
  return useMutation({
    mutationFn: () => hospitalizationService.submitNote(residentId, requestId),
    onSuccess: (data) => {
      invalidate()
      toast.success(data?.message || 'Marked as hospitalized')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to submit hospitalization')),
  })
}

export const useCancelHospitalizationRequestMutation = (residentId: string) => {
  const invalidate = useInvalidateHospitalization(residentId)
  return useMutation({
    mutationFn: (requestId: string) => hospitalizationService.cancelRequest(residentId, requestId),
    onSuccess: (data) => {
      invalidate()
      toast.success(data?.message || 'Hospitalization request cancelled')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to cancel request')),
  })
}

export const useSaveDischargeDraftMutation = (residentId: string) => {
  const invalidate = useInvalidateHospitalization(residentId)
  return useMutation({
    mutationFn: (data: FormData) => hospitalizationService.saveDischargeDraft(residentId, data),
    onSuccess: () => {
      invalidate()
      toast.success('Draft saved')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to save draft')),
  })
}

export const useMarkResidentReturnedMutation = (residentId: string) => {
  const invalidate = useInvalidateHospitalization(residentId)
  return useMutation({
    mutationFn: (data: FormData) => hospitalizationService.markReturned(residentId, data),
    onSuccess: (data) => {
      invalidate()
      toast.success(data?.message || 'Marked as returned')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to mark resident as returned')),
  })
}
