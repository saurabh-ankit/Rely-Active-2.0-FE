import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  AssetServicePaymentList,
  PayableAssetService,
  PayableBill,
  PayableKind,
  PayablePurchaseOrder,
  PoPaymentList,
  VendorPayInput,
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

// ── Paying what is owed ───────────────────────────────────────────────────────

/** Where each kind is paid, and how the server names its allocations. */
const PAY_ROUTES = {
  BILL: { url: API_ENDPOINTS.vendorPayments.billPayments, list: 'billAllocations', id: 'expenseId' },
  PO: { url: API_ENDPOINTS.vendorPayments.poPayments, list: 'poAllocations', id: 'poId' },
  SERVICE: { url: API_ENDPOINTS.vendorPayments.servicePayments, list: 'serviceAllocations', id: 'serviceLogId' },
} as const satisfies Record<PayableKind, { url: string; list: string; id: string }>

/** The multipart body of a payment: allocations and categories as JSON, the vendor's invoice as `invoice`. */
export const toVendorPayFormData = (kind: PayableKind, input: VendorPayInput): FormData => {
  const form = new FormData()
  const append = (key: string, value: string | undefined) => {
    if (value) form.append(key, value)
  }
  const route = PAY_ROUTES[kind]
  form.append(route.list, JSON.stringify(input.allocations.map((a) => ({ [route.id]: a.id, amount: a.amount }))))
  append('paymentStatus', input.paymentStatus)
  append('paymentMode', input.paymentMode)
  append('fundingSource', input.fundingSource)
  append('paymentReference', input.paymentReference)
  append('bankName', input.bankName)
  append('paymentDate', input.paymentDate)
  append('notes', input.notes)
  append('categoryId', input.categoryId)
  if (input.categoryIds?.length) form.append('categoryIds', JSON.stringify(input.categoryIds))
  if (input.categoryDistributions?.length) {
    form.append('categoryDistributions', JSON.stringify(input.categoryDistributions))
  }
  if (input.invoice) form.append('invoice', input.invoice)
  return form
}

export const payVendorAPI = async (locationId: string, kind: PayableKind, input: VendorPayInput) => {
  const response = await api.post<ApiResponse<unknown>>(
    PAY_ROUTES[kind].url.replace(':locationId', locationId),
    toVendorPayFormData(kind, input),
    multipartConfig,
  )
  return response.data
}

export const getPayableBillsAPI = async (locationId: string) => {
  const response = await api.get<ApiResponse<PayableBill[]>>(
    API_ENDPOINTS.vendorPayments.payableBills.replace(':locationId', locationId),
  )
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

export const voidAssetServicePaymentAPI = async (locationId: string, paymentId: string, reason: string) => {
  const response = await api.delete<ApiResponse<null>>(
    API_ENDPOINTS.vendorPayments.servicePayment.replace(':locationId', locationId).replace(':paymentId', paymentId),
    { data: { reason } },
  )
  return response.data
}
