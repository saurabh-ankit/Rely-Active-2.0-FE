import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { residentInOutService } from '@/lib/services/residentInOutService'
import type { MarkInPayload, MarkOutPayload, ResidentInOutStatus } from '@/lib/types/residentInOut'
import type { ServicePauseApiResponse } from '@/lib/types/servicePause'
import { RESIDENT_IN_OUT_KEY, useInvalidateServicePauses } from './servicePause'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

export const useResidentInOutQuery = (residentId?: string, enabled = true) =>
  useQuery<ResidentInOutStatus>({
    queryKey: [...RESIDENT_IN_OUT_KEY, residentId],
    queryFn: () => residentInOutService.getStatus(residentId!),
    enabled: enabled && !!residentId,
  })

/** Going out or coming back changes the same screens as pausing and resuming. */
const useInOutMutation = <TPayload>(
  residentId: string,
  mutationFn: (payload: TPayload) => Promise<ServicePauseApiResponse<ResidentInOutStatus>>,
  fallback: string,
) => {
  const invalidate = useInvalidateServicePauses(residentId)
  return useMutation({
    mutationFn,
    onSuccess: (data) => {
      invalidate()
      toast.success(data?.message || 'Saved')
    },
    onError: (error: ApiError) => {
      invalidate()
      toast.error(error?.response?.data?.message || error?.message || fallback)
    },
  })
}

export const useMarkOutMutation = (residentId: string) =>
  useInOutMutation(
    residentId,
    (payload: MarkOutPayload) => residentInOutService.markOut(residentId, payload),
    'Failed to mark the resident out',
  )

export const useMarkInMutation = (residentId: string) =>
  useInOutMutation(
    residentId,
    (payload: MarkInPayload) => residentInOutService.markIn(residentId, payload),
    'Failed to mark the resident in',
  )
