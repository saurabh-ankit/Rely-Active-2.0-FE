import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type { HospitalDeathDefaults, InitiateMccdPayload, LifeRecord } from '@/lib/types/lifeRecord'

const endpoints = API_ENDPOINTS.resident

export const lifeRecordService = {
  get: async (residentId: string): Promise<LifeRecord | null> => {
    const response = await api.get(endpoints.lifeRecord(residentId))
    return response.data?.data ?? null
  },

  initiate: async (residentId: string, payload: InitiateMccdPayload): Promise<{ message?: string }> => {
    const response = await api.post(endpoints.lifeRecord(residentId), payload)
    return response.data
  },

  getHospitalDeathDefaults: async (residentId: string): Promise<HospitalDeathDefaults> => {
    const response = await api.get(endpoints.lifeRecordHospitalDeath(residentId))
    return response.data.data
  },

  recordHospitalDeath: async (residentId: string, data: FormData): Promise<{ message?: string }> => {
    const response = await api.post(endpoints.lifeRecordHospitalDeath(residentId), data, { timeout: 60_000 })
    return response.data
  },

  saveDocument: async (residentId: string, data: FormData): Promise<{ message?: string }> => {
    const response = await api.put(endpoints.lifeRecordDocument(residentId), data, { timeout: 60_000 })
    return response.data
  },
}
