import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  PettyCashAnalytics,
  PettyCashAnalyticsParams,
  PettyCashCategoriesPayload,
  PettyCashCategoryInput,
  PettyCashDepartmentBalancesPage,
  PettyCashEntry,
  PettyCashEntryInput,
  PettyCashPagination,
  PettyCashQueryParams,
  PettyCashSummary,
} from '@/lib/types/pettyCash'

type ApiResponse<T> = { success: boolean; message?: string; data: T }

const multipartConfig = { timeout: 60_000 }

const entriesUrl = (locationId: string) => API_ENDPOINTS.pettyCash.entries.replace(':locationId', locationId)
const entryUrl = (locationId: string, id: string) =>
  API_ENDPOINTS.pettyCash.entry.replace(':locationId', locationId).replace(':id', id)
const categoriesUrl = (locationId: string) => API_ENDPOINTS.pettyCash.categories.replace(':locationId', locationId)
const categoryUrl = (locationId: string, categoryId: string) =>
  API_ENDPOINTS.pettyCash.category.replace(':locationId', locationId).replace(':categoryId', categoryId)

/** The multipart body of an entry; the server reads lists as JSON and the receipt from `receipts`. */
export const toPettyCashFormData = (input: Partial<PettyCashEntryInput>): FormData => {
  const form = new FormData()
  const append = (key: string, value: string | number | undefined | null) => {
    if (value !== undefined && value !== null) form.append(key, String(value))
  }
  append('date', input.date)
  append('amount', input.amount)
  append('type', input.type)
  append('description', input.description)
  append('paymentMode', input.paymentMode)
  append('referenceNumber', input.referenceNumber)
  append('otherThanPOVendor', input.otherThanPOVendor)
  append('residentId', input.residentId)
  append('priceToResident', input.priceToResident)
  append('categoryId', input.categoryId)
  if (input.categoryIds?.length) form.append('categoryIds', JSON.stringify(input.categoryIds))
  if (input.categoryDistributions?.length) {
    form.append('categoryDistributions', JSON.stringify(input.categoryDistributions))
  }
  if (input.receipt) form.append('receipts', input.receipt)
  return form
}

/** One page of "Balance by department". */
export const getPettyCashDepartmentBalancesAPI = async (locationId: string, page: number, limit: number) => {
  const response = await api.get<ApiResponse<PettyCashDepartmentBalancesPage>>(
    API_ENDPOINTS.pettyCash.departmentBalances.replace(':locationId', locationId),
    { params: { page, limit } },
  )
  return response.data
}

/** Per department: budget added, expense, and what residents paid. */
export const getPettyCashAnalyticsAPI = async (locationId: string, params?: PettyCashAnalyticsParams) => {
  const response = await api.get<ApiResponse<PettyCashAnalytics>>(
    API_ENDPOINTS.pettyCash.analytics.replace(':locationId', locationId),
    { params },
  )
  return response.data
}

/** The Analytics tab as an .xlsx file (the period only; every department is in it). */
export const exportPettyCashAnalyticsAPI = async (locationId: string, params?: PettyCashAnalyticsParams) => {
  const response = await api.get<Blob>(API_ENDPOINTS.pettyCash.analyticsExport.replace(':locationId', locationId), {
    params,
    responseType: 'blob',
    timeout: 120_000,
  })
  return response.data
}

export const getPettyCashSummaryAPI = async (locationId: string) => {
  const response = await api.get<ApiResponse<PettyCashSummary>>(
    API_ENDPOINTS.pettyCash.summary.replace(':locationId', locationId),
  )
  return response.data
}

export const getPettyCashEntriesAPI = async (locationId: string, params?: PettyCashQueryParams) => {
  const response = await api.get<ApiResponse<{ entries: PettyCashEntry[]; pagination: PettyCashPagination }>>(
    entriesUrl(locationId),
    { params },
  )
  return response.data
}

/** One entry, or every row of a split entry. */
export const createPettyCashEntryAPI = async (locationId: string, input: PettyCashEntryInput) => {
  const response = await api.post<ApiResponse<PettyCashEntry | PettyCashEntry[]>>(
    entriesUrl(locationId),
    toPettyCashFormData(input),
    multipartConfig,
  )
  return response.data
}

export const updatePettyCashEntryAPI = async (locationId: string, id: string, input: Partial<PettyCashEntryInput>) => {
  const response = await api.put<ApiResponse<PettyCashEntry>>(
    entryUrl(locationId, id),
    toPettyCashFormData(input),
    multipartConfig,
  )
  return response.data
}

export const deletePettyCashEntryAPI = async (locationId: string, id: string, reason: string) => {
  const response = await api.delete<ApiResponse<PettyCashEntry | PettyCashEntry[]>>(entryUrl(locationId, id), {
    data: { reason },
  })
  return response.data
}

export const getPettyCashCategoriesAPI = async (locationId: string) => {
  const response = await api.get<ApiResponse<PettyCashCategoriesPayload>>(categoriesUrl(locationId))
  return response.data
}

export const createPettyCashCategoryAPI = async (locationId: string, input: PettyCashCategoryInput) => {
  const response = await api.post<ApiResponse<PettyCashCategoriesPayload>>(categoriesUrl(locationId), input)
  return response.data
}

export const updatePettyCashCategoryAPI = async (
  locationId: string,
  categoryId: string,
  input: PettyCashCategoryInput,
) => {
  const response = await api.put<ApiResponse<PettyCashCategoriesPayload>>(categoryUrl(locationId, categoryId), input)
  return response.data
}

export const deletePettyCashCategoryAPI = async (locationId: string, categoryId: string) => {
  const response = await api.delete<ApiResponse<PettyCashCategoriesPayload>>(categoryUrl(locationId, categoryId))
  return response.data
}
