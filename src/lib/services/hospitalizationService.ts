import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  CreateHospitalizationRequestPayload,
  HospitalizationApiResponse,
  HospitalizationRequest,
} from '@/lib/types/hospitalization'

const endpoints = API_ENDPOINTS.resident

export const createHospitalizationRequestAPI = async (
  residentId: string,
  payload: CreateHospitalizationRequestPayload,
): Promise<HospitalizationApiResponse<HospitalizationRequest>> => {
  const response = await api.post(endpoints.hospitalizationRequests(residentId), payload)
  return response.data
}

// Every call takes a clinical subject id: the resident, or `<residentId>:<familyMemberId>`.

/** The person's open request; `null` when there is none. */
export const getActiveHospitalizationRequestAPI = async (
  residentId: string,
): Promise<HospitalizationRequest | null> => {
  const response = await api.get(endpoints.hospitalizationActive(residentId))
  return response.data?.data ?? null
}

export const getHospitalizationRequestAPI = async (
  residentId: string,
  requestId: string,
): Promise<HospitalizationRequest> => {
  const response = await api.get(endpoints.hospitalizationRequest(residentId, requestId))
  return response.data?.data
}

export const saveHospitalizationNoteAPI = async (
  residentId: string,
  requestId: string,
  data: FormData,
): Promise<HospitalizationApiResponse<HospitalizationRequest>> => {
  const response = await api.put(endpoints.hospitalizationNote(residentId, requestId), data, { timeout: 60_000 })
  return response.data
}

export const submitHospitalizationNoteAPI = async (
  residentId: string,
  requestId: string,
): Promise<HospitalizationApiResponse<HospitalizationRequest>> => {
  const response = await api.post(endpoints.hospitalizationSubmit(residentId, requestId))
  return response.data
}

export const cancelHospitalizationRequestAPI = async (
  residentId: string,
  requestId: string,
): Promise<HospitalizationApiResponse<null>> => {
  const response = await api.delete(endpoints.hospitalizationRequest(residentId, requestId))
  return response.data
}

export const markResidentReturnedAPI = async (
  residentId: string,
  data: FormData,
): Promise<HospitalizationApiResponse<null>> => {
  const response = await api.post(endpoints.hospitalizationReturn(residentId), data, { timeout: 60_000 })
  return response.data
}

export const saveDischargeDraftAPI = async (
  residentId: string,
  data: FormData,
): Promise<HospitalizationApiResponse<null>> => {
  const response = await api.put(endpoints.hospitalizationReturnDraft(residentId), data, { timeout: 60_000 })
  return response.data
}

export const getHospitalizationHistoryAPI = async (residentId: string): Promise<HospitalizationRequest[]> => {
  const response = await api.get(endpoints.hospitalizationHistory(residentId))
  return response.data?.data ?? []
}

export const hospitalizationService = {
  createRequest: createHospitalizationRequestAPI,
  getActiveRequest: getActiveHospitalizationRequestAPI,
  getRequest: getHospitalizationRequestAPI,
  saveNote: saveHospitalizationNoteAPI,
  submitNote: submitHospitalizationNoteAPI,
  cancelRequest: cancelHospitalizationRequestAPI,
  markReturned: markResidentReturnedAPI,
  saveDischargeDraft: saveDischargeDraftAPI,
  getHistory: getHospitalizationHistoryAPI,
}

/** The complete hospitalization details, rendered as a PDF by the server. */
export const downloadHospitalizationDetailsPdfAPI = async (residentId: string, requestId: string): Promise<Blob> => {
  const response = await api.get(endpoints.hospitalizationDetailsPdf(residentId, requestId), {
    responseType: 'blob',
    timeout: 60_000,
  })
  return response.data
}
