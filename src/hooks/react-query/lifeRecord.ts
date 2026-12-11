import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { lifeRecordService } from '@/lib/services/lifeRecordService'
import type { InitiateMccdPayload, LifeRecord } from '@/lib/types/lifeRecord'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

export const lifeRecordKey = (residentId?: string) => ['residents', 'life-record', residentId] as const

export const useLifeRecordQuery = (residentId?: string, enabled = true) =>
  useQuery<LifeRecord | null>({
    queryKey: lifeRecordKey(residentId),
    queryFn: () => lifeRecordService.get(residentId!),
    enabled: enabled && !!residentId,
    // The doctor decides from another app, so look again while the request is waiting.
    refetchInterval: (query) => (query.state.data?.status === 'DEATH_INITIATED' ? 30_000 : false),
  })

const useLifeRecordMutation = <T>(
  residentId: string,
  mutationFn: (input: T) => Promise<{ message?: string }>,
  success: string,
  failure: string,
) => {
  const queryClient = useQueryClient()
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: lifeRecordKey(residentId) })
    void queryClient.invalidateQueries({ queryKey: ['residents', 'list'] })
    void queryClient.invalidateQueries({ queryKey: ['residents', 'timeline', residentId] })
  }
  return useMutation({
    mutationFn,
    onSuccess: (data) => {
      invalidate()
      toast.success(data?.message || success)
    },
    onError: (error: ApiError) => {
      invalidate()
      toast.error(error?.response?.data?.message || error?.message || failure)
    },
  })
}

export const useInitiateMccdMutation = (residentId: string) =>
  useLifeRecordMutation(
    residentId,
    (payload: InitiateMccdPayload) => lifeRecordService.initiate(residentId, payload),
    'MCCD process initiated',
    'Failed to initiate MCCD',
  )

export const useSaveMccdDocumentMutation = (residentId: string) =>
  useLifeRecordMutation(
    residentId,
    (data: FormData) => lifeRecordService.saveDocument(residentId, data),
    'MCCD document saved',
    'Failed to save the MCCD document',
  )

export const useHospitalDeathDefaultsQuery = (residentId: string) =>
  useQuery({
    queryKey: ['residents', 'hospital-death', residentId],
    queryFn: () => lifeRecordService.getHospitalDeathDefaults(residentId),
  })

export const useRecordHospitalDeathMutation = (residentId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: FormData) => lifeRecordService.recordHospitalDeath(residentId, data),
    // The death changes nearly everything about the person, so all resident data is reloaded.
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['residents'] })
      toast.success(data?.message || 'MCCD document saved')
    },
    onError: (error: ApiError) => {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to save the MCCD document')
    },
  })
}
