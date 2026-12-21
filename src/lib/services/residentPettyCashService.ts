import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  ResidentPettyCashEntry,
  ResidentPettyCashEntryInput,
  ResidentPettyCashPagination,
  ResidentPettyCashQueryParams,
  ResidentPettyCashSummary,
} from '@/lib/types/residentPettyCash'

type ApiResponse<T> = { success: boolean; message?: string; data: T }

const multipartConfig = { timeout: 60_000 }

/** The multipart body of an entry; the proof travels as `proof`. */
export const toResidentPettyCashFormData = (input: Partial<ResidentPettyCashEntryInput>): FormData => {
  const form = new FormData()
  const append = (key: string, value: string | number | undefined | null) => {
    if (value !== undefined && value !== null) form.append(key, String(value))
  }
  append('date', input.date)
  append('amount', input.amount)
  append('type', input.type)
  append('category', input.category)
  append('description', input.description)
  if (input.proof) form.append('proof', input.proof)
  return form
}

export const getResidentPettyCashSummaryAPI = async (residentId: string) => {
  const response = await api.get<ApiResponse<ResidentPettyCashSummary>>(
    API_ENDPOINTS.resident.pettyCashSummary(residentId),
  )
  return response.data
}

export const getResidentPettyCashEntriesAPI = async (residentId: string, params?: ResidentPettyCashQueryParams) => {
  const response = await api.get<
    ApiResponse<{ entries: ResidentPettyCashEntry[]; pagination: ResidentPettyCashPagination }>
  >(API_ENDPOINTS.resident.pettyCash(residentId), { params })
  return response.data
}

export const createResidentPettyCashEntryAPI = async (residentId: string, input: ResidentPettyCashEntryInput) => {
  const response = await api.post<ApiResponse<ResidentPettyCashEntry>>(
    API_ENDPOINTS.resident.pettyCash(residentId),
    toResidentPettyCashFormData(input),
    multipartConfig,
  )
  return response.data
}

export const updateResidentPettyCashEntryAPI = async (
  residentId: string,
  id: string,
  input: Partial<ResidentPettyCashEntryInput>,
) => {
  const response = await api.put<ApiResponse<ResidentPettyCashEntry>>(
    API_ENDPOINTS.resident.pettyCashEntry(residentId, id),
    toResidentPettyCashFormData(input),
    multipartConfig,
  )
  return response.data
}

export const deleteResidentPettyCashEntryAPI = async (residentId: string, id: string, reason: string) => {
  const response = await api.delete<ApiResponse<ResidentPettyCashEntry>>(
    API_ENDPOINTS.resident.pettyCashEntry(residentId, id),
    { data: { reason } },
  )
  return response.data
}

/** The statement as a PDF, for the filters given. */
export const exportResidentPettyCashAPI = async (residentId: string, params?: ResidentPettyCashQueryParams) => {
  const response = await api.get<Blob>(API_ENDPOINTS.resident.pettyCashExport(residentId), {
    params,
    responseType: 'blob',
    timeout: 120_000,
  })
  return response.data
}
