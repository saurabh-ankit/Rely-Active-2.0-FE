import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  ServiceBillingHistory,
  ServiceBillingRule,
  ServiceBillingRuleInput,
  ServiceBillingSettings,
  TicketChargeChange,
  TicketChargeInput,
  TicketCharging,
  PayTicketVendorInput,
  TicketSettlementDetails,
  SettleVendorInput,
  VendorAccounts,
  VendorDues,
  VendorStatement,
} from '@/lib/types/serviceBilling'
import type { ApprovalRequiredResult } from '@/lib/types/expenseApproval'

type ApiResponse<T> = { success: boolean; message?: string; data: T }

const url = (endpoint: string, locationId: string) => endpoint.replace(':locationId', locationId)

export const getServiceBillingSettingsAPI = async (locationId: string) => {
  const res = await api.get<ApiResponse<ServiceBillingSettings>>(url(API_ENDPOINTS.serviceBilling.rules, locationId))
  return res.data.data
}

export const saveServiceBillingRuleAPI = async (locationId: string, input: ServiceBillingRuleInput) => {
  const res = await api.put<ApiResponse<ServiceBillingRule>>(url(API_ENDPOINTS.serviceBilling.rules, locationId), input)
  return res.data.data
}

export const removeServiceBillingRuleAPI = async (locationId: string, ruleId: string, reason: string) => {
  await api.delete(url(API_ENDPOINTS.serviceBilling.rule, locationId).replace(':ruleId', ruleId), { data: { reason } })
}

export const getServiceBillingHistoryAPI = async (locationId: string, page: number) => {
  const res = await api.get<ApiResponse<ServiceBillingHistory>>(url(API_ENDPOINTS.serviceBilling.history, locationId), {
    params: { page, limit: 10 },
  })
  return res.data.data
}

const { charges: list, charge: one, waiveCharge, adjustCharge, invoice, chargeHistory } = API_ENDPOINTS.tickets

const changed = async (request: Promise<{ data: ApiResponse<TicketCharging> }>) => (await request).data.data

export const addTicketChargeAPI = (locationId: string | null, ticketId: string, input: TicketChargeInput) =>
  changed(api.post(list(ticketId, locationId), input))

export const editTicketChargeAPI = (
  locationId: string | null,
  ticketId: string,
  chargeId: string,
  input: TicketChargeInput,
) => changed(api.put(one(ticketId, chargeId, locationId), input))

export const removeTicketChargeAPI = (locationId: string | null, ticketId: string, chargeId: string) =>
  changed(api.delete(one(ticketId, chargeId, locationId)))

export const waiveTicketChargeAPI = (locationId: string | null, ticketId: string, chargeId: string, reason: string) =>
  changed(api.post(waiveCharge(ticketId, chargeId, locationId), { reason }))

export const adjustTicketChargeAPI = (
  locationId: string | null,
  ticketId: string,
  chargeId: string,
  input: { amount: number; reason: string },
) => changed(api.post(adjustCharge(ticketId, chargeId, locationId), input))

export const createTicketInvoiceAPI = (locationId: string | null, ticketId: string) =>
  changed(api.post(invoice(ticketId, locationId)))

export const getTicketChargeHistoryAPI = async (locationId: string | null, ticketId: string) => {
  const res = await api.get<ApiResponse<TicketChargeChange[]>>(chargeHistory(ticketId, locationId))
  return res.data.data
}

const { settlement, settlementPayments } = API_ENDPOINTS.tickets

export const getTicketSettlementAPI = async (locationId: string | null, ticketId: string) =>
  (await api.get<ApiResponse<TicketSettlementDetails>>(settlement(ticketId, locationId))).data.data

/** The ticket as it is now, or the request when the payment was held for approval. */
export const payTicketVendorAPI = async (
  locationId: string | null,
  ticketId: string,
  { bill, ...input }: PayTicketVendorInput,
) => {
  const form = new FormData()
  Object.entries(input).forEach(([key, value]) => form.append(key, String(value)))
  if (bill) form.append('bill', bill)
  const response = await api.post<ApiResponse<TicketCharging | ApprovalRequiredResult>>(
    settlementPayments(ticketId, locationId),
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  )
  return response.data
}

export interface DateRange {
  from: string
  to: string
}

const { outsourced, outsourcedPerson } = API_ENDPOINTS.vendorPayments

export const getVendorAccountsAPI = async (locationId: string, params: DateRange & { departmentId?: string }) =>
  (await api.get<ApiResponse<VendorAccounts>>(outsourced(locationId), { params })).data.data

export const getVendorStatementAPI = async (locationId: string, vendorUserId: string, params: DateRange) =>
  (await api.get<ApiResponse<VendorStatement>>(outsourcedPerson(locationId, vendorUserId), { params })).data.data

export const getVendorDuesAPI = async (locationId: string, vendorUserId: string) =>
  (await api.get<ApiResponse<VendorDues>>(`${outsourcedPerson(locationId, vendorUserId)}/due`)).data.data

export const settleVendorAPI = async (
  locationId: string,
  vendorUserId: string,
  { settlementIds, bill, ...input }: SettleVendorInput,
) => {
  const form = new FormData()
  form.append('settlementIds', JSON.stringify(settlementIds))
  Object.entries(input).forEach(([key, value]) => form.append(key, String(value)))
  if (bill) form.append('bill', bill)
  // The request comes back when the payment was held for approval.
  const response = await api.post<ApiResponse<unknown>>(
    `${outsourcedPerson(locationId, vendorUserId)}/payments`,
    form,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60_000,
    },
  )
  return response.data
}

export const voidVendorPaymentAPI = async (
  locationId: string,
  vendorUserId: string,
  paymentId: string,
  reason: string,
) => {
  await api.delete(`${outsourcedPerson(locationId, vendorUserId)}/payments/${paymentId}`, {
    data: { reason },
    timeout: 60_000,
  })
}

export const exportVendorStatementAPI = async (locationId: string, vendorUserId: string, params: DateRange) =>
  (
    await api.get<Blob>(`${outsourcedPerson(locationId, vendorUserId)}/export/xlsx`, {
      params,
      responseType: 'blob',
      timeout: 120_000,
    })
  ).data
