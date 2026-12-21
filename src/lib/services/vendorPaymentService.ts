import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  AssetServicePayment,
  AssetServicePaymentInput,
  AssetServicePaymentList,
  PayableAssetService,
  PayablePurchaseOrder,
  PoPayment,
  PoPaymentInput,
  PoPaymentList,
  VendorPayment,
  VendorPaymentFormOptions,
  VendorPaymentInput,
  VendorPaymentList,
  VendorPaymentQueryParams,
} from '@/lib/types/vendorPayment'

type ApiResponse<T> = { success: boolean; message?: string; data: T }

const multipartConfig = { timeout: 60_000 }

const listUrl = (locationId: string) => API_ENDPOINTS.vendorPayments.list.replace(':locationId', locationId)
const recordUrl = (locationId: string, id: string) =>
  API_ENDPOINTS.vendorPayments.record.replace(':locationId', locationId).replace(':id', id)

/** The multipart body: plain fields as text, lists as JSON, and each document beside its type and name. */
export const toVendorPaymentFormData = (input: Partial<VendorPaymentInput>): FormData => {
  const form = new FormData()
  const append = (key: string, value: string | number | undefined | null) => {
    if (value !== undefined && value !== null) form.append(key, String(value))
  }
  const scalars = [
    'expenseDate',
    'paymentDate',
    'categoryId',
    'supplierId',
    'vendorName',
    'vendorPhone',
    'vendorEmail',
    'vendorAddress',
    'residentId',
    'residentCharge',
    'particulars',
    'billNumber',
    'payableAmount',
    'paidAmount',
    'paymentMode',
    'fundingSource',
    'paymentStatus',
    'bankName',
    'referenceNumber',
    'remarks',
    'newPaymentDescription',
    'acknowledgementChannel',
    'acknowledgementNotes',
  ] as const
  for (const key of scalars) append(key, input[key])

  if (input.categoryIds?.length) form.append('categoryIds', JSON.stringify(input.categoryIds))
  if (input.categoryDistributions?.length) {
    form.append('categoryDistributions', JSON.stringify(input.categoryDistributions))
  }
  if (input.lineItems) form.append('lineItems', JSON.stringify(input.lineItems))
  if (input.removedDocIds?.length) form.append('removedDocIds', JSON.stringify(input.removedDocIds))
  if (input.documents?.length) {
    form.append(
      'documentMeta',
      JSON.stringify(input.documents.map((d) => ({ documentType: d.documentType, documentName: d.documentName }))),
    )
    for (const doc of input.documents) form.append('files', doc.file)
  }
  return form
}

export const getVendorPaymentsAPI = async (locationId: string, params?: VendorPaymentQueryParams) => {
  const response = await api.get<ApiResponse<VendorPaymentList>>(listUrl(locationId), { params })
  return response.data
}

export const getVendorPaymentAPI = async (locationId: string, id: string) => {
  const response = await api.get<ApiResponse<VendorPayment>>(recordUrl(locationId, id))
  return response.data
}

export const getVendorPaymentOptionsAPI = async (locationId: string) => {
  const response = await api.get<ApiResponse<VendorPaymentFormOptions>>(
    API_ENDPOINTS.vendorPayments.options.replace(':locationId', locationId),
  )
  return response.data
}

export const createVendorPaymentAPI = async (locationId: string, input: VendorPaymentInput) => {
  const response = await api.post<ApiResponse<VendorPayment>>(
    listUrl(locationId),
    toVendorPaymentFormData(input),
    multipartConfig,
  )
  return response.data
}

export const updateVendorPaymentAPI = async (locationId: string, id: string, input: Partial<VendorPaymentInput>) => {
  const response = await api.put<ApiResponse<VendorPayment>>(
    recordUrl(locationId, id),
    toVendorPaymentFormData(input),
    multipartConfig,
  )
  return response.data
}

export const deleteVendorPaymentAPI = async (locationId: string, id: string, reason: string) => {
  const response = await api.delete<ApiResponse<null>>(recordUrl(locationId, id), { data: { reason } })
  return response.data
}

/** The filtered register as an .xlsx file. */
export const exportVendorPaymentsAPI = async (locationId: string, params?: VendorPaymentQueryParams) => {
  const response = await api.get<Blob>(API_ENDPOINTS.vendorPayments.exportXlsx.replace(':locationId', locationId), {
    params,
    responseType: 'blob',
    timeout: 120_000,
  })
  return response.data
}

// ── Purchase order payments ───────────────────────────────────────────────────

export const getPayablePurchaseOrdersAPI = async (locationId: string, supplierId?: string) => {
  const response = await api.get<ApiResponse<PayablePurchaseOrder[]>>(
    API_ENDPOINTS.vendorPayments.payablePurchaseOrders.replace(':locationId', locationId),
    { params: supplierId ? { supplierId } : undefined },
  )
  return response.data
}

export const getPurchaseOrderPaymentsAPI = async (locationId: string, poId: string) => {
  const response = await api.get<ApiResponse<PoPaymentList>>(
    API_ENDPOINTS.vendorPayments.purchaseOrderPayments.replace(':locationId', locationId).replace(':poId', poId),
  )
  return response.data
}

/** The multipart body of a PO payment: allocations and categories as JSON, the invoice as `invoice`. */
export const toPoPaymentFormData = (input: PoPaymentInput): FormData => {
  const form = new FormData()
  const append = (key: string, value: string | undefined) => {
    if (value) form.append(key, value)
  }
  form.append('poAllocations', JSON.stringify(input.poAllocations))
  form.append('paymentMode', input.paymentMode)
  append('paymentStatus', input.paymentStatus)
  form.append('fundingSource', input.fundingSource)
  append('paymentReference', input.paymentReference)
  append('bankName', input.bankName)
  append('paymentDate', input.paymentDate)
  append('notes', input.notes)
  append('categoryId', input.categoryId)
  append('acknowledgementChannel', input.acknowledgementChannel)
  if (input.categoryIds?.length) form.append('categoryIds', JSON.stringify(input.categoryIds))
  if (input.categoryDistributions?.length) {
    form.append('categoryDistributions', JSON.stringify(input.categoryDistributions))
  }
  if (input.invoice) form.append('invoice', input.invoice)
  return form
}

export const recordPoPaymentAPI = async (locationId: string, input: PoPaymentInput) => {
  const response = await api.post<ApiResponse<{ payments: PoPayment[]; summaries: PayablePurchaseOrder[] }>>(
    API_ENDPOINTS.vendorPayments.poPayments.replace(':locationId', locationId),
    toPoPaymentFormData(input),
    multipartConfig,
  )
  return response.data
}

export const voidPoPaymentAPI = async (locationId: string, paymentId: string, reason: string) => {
  const response = await api.delete<ApiResponse<null>>(
    API_ENDPOINTS.vendorPayments.poPayment.replace(':locationId', locationId).replace(':paymentId', paymentId),
    { data: { reason } },
  )
  return response.data
}

// ── Asset service payments ────────────────────────────────────────────────────

export const getPayableAssetServicesAPI = async (locationId: string, assetVendorId?: string) => {
  const response = await api.get<ApiResponse<PayableAssetService[]>>(
    API_ENDPOINTS.vendorPayments.payableAssetServices.replace(':locationId', locationId),
    { params: assetVendorId ? { assetVendorId } : undefined },
  )
  return response.data
}

export const getAssetServicePaymentsAPI = async (locationId: string, serviceLogId: string) => {
  const response = await api.get<ApiResponse<AssetServicePaymentList>>(
    API_ENDPOINTS.vendorPayments.assetServicePayments
      .replace(':locationId', locationId)
      .replace(':serviceLogId', serviceLogId),
  )
  return response.data
}

/** Same multipart body as a PO payment, with `serviceAllocations` in place of `poAllocations`. */
export const toServicePaymentFormData = (input: AssetServicePaymentInput): FormData => {
  const { serviceAllocations, ...rest } = input
  const form = toPoPaymentFormData({ ...rest, poAllocations: [] })
  form.delete('poAllocations')
  form.append('serviceAllocations', JSON.stringify(serviceAllocations))
  return form
}

export const recordAssetServicePaymentAPI = async (locationId: string, input: AssetServicePaymentInput) => {
  const response = await api.post<ApiResponse<{ payments: AssetServicePayment[]; summaries: PayableAssetService[] }>>(
    API_ENDPOINTS.vendorPayments.servicePayments.replace(':locationId', locationId),
    toServicePaymentFormData(input),
    multipartConfig,
  )
  return response.data
}

export const voidAssetServicePaymentAPI = async (locationId: string, paymentId: string, reason: string) => {
  const response = await api.delete<ApiResponse<null>>(
    API_ENDPOINTS.vendorPayments.servicePayment.replace(':locationId', locationId).replace(':paymentId', paymentId),
    { data: { reason } },
  )
  return response.data
}
