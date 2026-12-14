import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  PausableServiceItem,
  PauseServicesPayload,
  ServicePause,
  ServicePauseApiResponse,
} from '@/lib/types/servicePause'

const endpoints = API_ENDPOINTS.resident

export const servicePauseService = {
  getAvailable: async (residentId: string): Promise<PausableServiceItem[]> => {
    const response = await api.get(endpoints.servicePausesAvailable(residentId))
    return response.data?.data ?? []
  },

  getPauses: async (residentId: string): Promise<ServicePause[]> => {
    const response = await api.get(endpoints.servicePauses(residentId))
    return response.data?.data ?? []
  },

  /** Every pause, including the ones already resumed. */
  getHistory: async (residentId: string): Promise<ServicePause[]> => {
    const response = await api.get(endpoints.servicePauses(residentId), { params: { includeResumed: true } })
    return response.data?.data ?? []
  },

  pause: async (
    residentId: string,
    payload: PauseServicesPayload,
  ): Promise<ServicePauseApiResponse<ServicePause[]>> => {
    const response = await api.post(endpoints.servicePauses(residentId), payload)
    return response.data
  },

  resume: async (residentId: string, pauseIds: string[]): Promise<ServicePauseApiResponse<ServicePause[]>> => {
    const response = await api.post(endpoints.servicePausesResume(residentId), { pauseIds })
    return response.data
  },
}
