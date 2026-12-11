import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type { MarkInPayload, MarkOutPayload, ResidentInOutStatus } from '@/lib/types/residentInOut'
import type { ServicePauseApiResponse } from '@/lib/types/servicePause'

const endpoints = API_ENDPOINTS.resident

export const residentInOutService = {
  getStatus: async (residentId: string): Promise<ResidentInOutStatus> => {
    const response = await api.get(endpoints.inOut(residentId))
    return response.data?.data
  },

  markOut: async (
    residentId: string,
    payload: MarkOutPayload,
  ): Promise<ServicePauseApiResponse<ResidentInOutStatus>> => {
    const response = await api.post(endpoints.markOut(residentId), payload)
    return response.data
  },

  markIn: async (residentId: string, payload: MarkInPayload): Promise<ServicePauseApiResponse<ResidentInOutStatus>> => {
    const response = await api.post(endpoints.markIn(residentId), payload)
    return response.data
  },
}
