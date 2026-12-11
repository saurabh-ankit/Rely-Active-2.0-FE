import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { parseClinicalSubject } from '@/lib/clinicalSubject'
import { servicePauseService } from '@/lib/services/servicePauseService'
import type { PausableServiceItem, PauseServicesPayload, ServicePause } from '@/lib/types/servicePause'
import { MEDICAL_KEYS } from './medical'
import { RESIDENT_KEYS } from './resident'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

const errorMessage = (error: ApiError, fallback: string) => error?.response?.data?.message || error?.message || fallback

export const RESIDENT_IN_OUT_KEY = ['residents', 'in-out'] as const

export const SERVICE_PAUSE_KEYS = {
  all: ['residents', 'service-pauses'] as const,
  available: (residentId?: string) => ['residents', 'service-pauses', 'available', residentId] as const,
  current: (residentId?: string) => ['residents', 'service-pauses', 'current', residentId] as const,
  history: (residentId?: string) => ['residents', 'service-pauses', 'history', residentId] as const,
}

export const useAvailableServicesQuery = (residentId?: string, enabled = true) =>
  useQuery<PausableServiceItem[]>({
    queryKey: SERVICE_PAUSE_KEYS.available(residentId),
    queryFn: () => servicePauseService.getAvailable(residentId!),
    enabled: enabled && !!residentId,
  })

export const useServicePausesQuery = (residentId?: string, enabled = true) =>
  useQuery<ServicePause[]>({
    queryKey: SERVICE_PAUSE_KEYS.current(residentId),
    queryFn: () => servicePauseService.getPauses(residentId!),
    enabled: enabled && !!residentId,
  })

export const useServicePauseHistoryQuery = (residentId?: string, enabled = true) =>
  useQuery<ServicePause[]>({
    queryKey: SERVICE_PAUSE_KEYS.history(residentId),
    queryFn: () => servicePauseService.getHistory(residentId!),
    enabled: enabled && !!residentId,
  })

/** Refresh everything a pause or resume changes. */
export const useInvalidateServicePauses = (residentId: string) => {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: SERVICE_PAUSE_KEYS.all })
    // Resuming by hand changes what an open exit still has paused, and the directory shows who is out.
    void queryClient.invalidateQueries({ queryKey: RESIDENT_IN_OUT_KEY })
    void queryClient.invalidateQueries({ queryKey: ['residents', 'list'] })
    // The care task list carries each task's paused status.
    void queryClient.invalidateQueries({ queryKey: MEDICAL_KEYS.assignments.all })
    void queryClient.invalidateQueries({ queryKey: RESIDENT_KEYS.byId(parseClinicalSubject(residentId).residentId) })
    void queryClient.invalidateQueries({ queryKey: ['residents', 'timeline', residentId] })
  }
}

export const usePauseServicesMutation = (residentId: string) => {
  const invalidate = useInvalidateServicePauses(residentId)
  return useMutation({
    mutationFn: (payload: PauseServicesPayload) => servicePauseService.pause(residentId, payload),
    onSuccess: (data) => {
      invalidate()
      toast.success(data?.message || 'Services paused')
    },
    onError: (error: ApiError) => {
      invalidate()
      toast.error(errorMessage(error, 'Failed to pause services'))
    },
  })
}

export const useResumeServicesMutation = (residentId: string) => {
  const invalidate = useInvalidateServicePauses(residentId)
  return useMutation({
    mutationFn: (pauseIds: string[]) => servicePauseService.resume(residentId, pauseIds),
    onSuccess: (data) => {
      invalidate()
      toast.success(data?.message || 'Services resumed')
    },
    onError: (error: ApiError) => {
      invalidate()
      toast.error(errorMessage(error, 'Failed to resume services'))
    },
  })
}
