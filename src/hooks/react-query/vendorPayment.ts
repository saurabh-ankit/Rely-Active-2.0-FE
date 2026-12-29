import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  createVendorPaymentAPI,
  deleteVendorPaymentAPI,
  exportVendorPaymentsAPI,
  getAssetServicePaymentsAPI,
  getPayableAssetServicesAPI,
  getPayableBillsAPI,
  getPayablePurchaseOrdersAPI,
  getPurchaseOrderPaymentsAPI,
  getVendorPaymentAPI,
  getVendorPaymentOptionsAPI,
  getVendorPaymentsAPI,
  payVendorAPI,
  updateVendorPaymentAPI,
  voidAssetServicePaymentAPI,
  voidPoPaymentAPI,
} from '@/lib/services/vendorPaymentService'
import {
  EXPENSE_APPROVAL_KEYS,
  isApprovalRequired,
  toastApprovalRequested,
  useInvalidateExpenseData,
} from '@/hooks/react-query/expenseApproval'
import { useLocationStore } from '@/lib/stores/locationStore'
import { VENDOR_LEDGER_KEY } from './serviceBilling'
import type {
  PayableKind,
  VendorPayInput,
  VendorPaymentInput,
  VendorPaymentQueryParams,
} from '@/lib/types/vendorPayment'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

const errorMessage = (error: ApiError, fallback: string) => error?.response?.data?.message || error.message || fallback

const useLocationId = () => useLocationStore((s) => s.selectedLocationId)

const KEYS = {
  list: 'vendor-payments',
  options: 'vendor-payment-options',
  payableBills: 'payable-bills',
  payablePos: 'payable-purchase-orders',
  poPayments: 'po-payments',
  payableServices: 'payable-asset-services',
  servicePayments: 'asset-service-payments',
} as const

export const useVendorPayments = (params?: VendorPaymentQueryParams) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.list, locationId, params],
    queryFn: () => getVendorPaymentsAPI(locationId!, params),
    enabled: !!locationId,
    // Keep the last page on screen while the next loads, but never another property's.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === locationId ? keepPreviousData(prev) : undefined),
  })
}

/** One expense, always read again when it is opened. */
export const useVendorPayment = (id: string) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.list, locationId, 'record', id],
    queryFn: () => getVendorPaymentAPI(locationId!, id),
    enabled: !!locationId,
    staleTime: 0,
  })
}

/** Registered vendors and residents of the property, for the expense form. */
export const useVendorPaymentOptions = (enabled = true) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.options, locationId],
    queryFn: () => getVendorPaymentOptionsAPI(locationId!),
    enabled: !!locationId && enabled,
  })
}

/** Re-reads vendor payments and petty cash after money moved, also from outside those pages. */
export const useRefreshVendorPayments = () => useInvalidateRegister()

/** A payment from petty cash moves the petty cash summary and log as well as the register. */
const useInvalidateRegister = () => {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: [KEYS.list] })
    queryClient.invalidateQueries({ queryKey: [KEYS.payableBills] })
    queryClient.invalidateQueries({ queryKey: [KEYS.payablePos] })
    queryClient.invalidateQueries({ queryKey: [KEYS.poPayments] })
    queryClient.invalidateQueries({ queryKey: [KEYS.payableServices] })
    queryClient.invalidateQueries({ queryKey: [KEYS.servicePayments] })
    queryClient.invalidateQueries({ queryKey: ['ticket-settlement'] })
    queryClient.invalidateQueries({ queryKey: [VENDOR_LEDGER_KEY] })
    queryClient.invalidateQueries({ queryKey: EXPENSE_APPROVAL_KEYS.all })
    queryClient.invalidateQueries({ queryKey: [EXPENSE_APPROVAL_KEYS.budgets] })
    queryClient.invalidateQueries({ queryKey: ['petty-cash-summary'] })
    queryClient.invalidateQueries({ queryKey: ['petty-cash-entries'] })
    queryClient.invalidateQueries({ queryKey: ['petty-cash-categories'] })
  }
}

/** Re-reads the payable purchase orders, e.g. after items were added to one and its total changed. */
export const useRefreshPayablePurchaseOrders = () => {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: [KEYS.payablePos] })
}

export const useCreateVendorPayment = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateRegister()
  const invalidateExpenses = useInvalidateExpenseData()
  return useMutation({
    mutationFn: (input: VendorPaymentInput) => createVendorPaymentAPI(locationId!, input),
    onSuccess: (data) => {
      // Over a department's limit or available budget: held for approval, nothing is recorded yet.
      if (isApprovalRequired(data)) {
        invalidateExpenses()
        toastApprovalRequested(data.message)
        return
      }
      invalidate()
      toast.success('Expense recorded')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to record the expense')),
  })
}

export const useUpdateVendorPayment = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateRegister()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<VendorPaymentInput> }) =>
      updateVendorPaymentAPI(locationId!, id, input),
    onSuccess: () => {
      invalidate()
      toast.success('Expense updated')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to update the expense')),
  })
}

export const useDeleteVendorPayment = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateRegister()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => deleteVendorPaymentAPI(locationId!, id, reason),
    onSuccess: () => {
      invalidate()
      toast.success('Expense deleted')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to delete the vendor expense')),
  })
}

/** Downloads the filtered register as an .xlsx file. */
export const useExportVendorPayments = () => {
  const locationId = useLocationId()
  return useMutation({
    mutationFn: async (params?: VendorPaymentQueryParams) => {
      const blob = await exportVendorPaymentsAPI(locationId!, params)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `vendor-payments-${new Date().toISOString().slice(0, 10)}.xlsx`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    },
    onSuccess: () => toast.success('Export downloaded'),
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to export expenses')),
  })
}

/** Pays one vendor for bills, purchase orders or asset services. */
export const usePayVendor = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateRegister()
  const invalidateExpenses = useInvalidateExpenseData()
  return useMutation({
    mutationFn: ({ kind, input }: { kind: PayableKind; input: VendorPayInput }) =>
      payVendorAPI(locationId!, kind, input),
    onSuccess: (data) => {
      // Over a department's limit: held for approval, nothing is recorded yet.
      if (isApprovalRequired(data)) {
        invalidateExpenses()
        toastApprovalRequested(data.message)
        return
      }
      invalidate()
      toast.success('Payment recorded')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to record the payment')),
  })
}

/** Bills entered as expenses with a balance to pay. */
export const usePayableBills = () => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.payableBills, locationId],
    queryFn: () => getPayableBillsAPI(locationId!),
    enabled: !!locationId,
  })
}

/** Purchase orders with a balance to pay, optionally of one vendor. */
export const usePayablePurchaseOrders = (supplierId?: string, enabled = true) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.payablePos, locationId, supplierId ?? null],
    queryFn: () => getPayablePurchaseOrdersAPI(locationId!, supplierId),
    enabled: !!locationId && enabled,
  })
}

/** The payments made against one purchase order. */
export const usePurchaseOrderPayments = (poId: string | null | undefined) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.poPayments, locationId, poId],
    queryFn: () => getPurchaseOrderPaymentsAPI(locationId!, poId!),
    enabled: !!locationId && !!poId,
  })
}

export const useVoidPoPayment = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateRegister()
  return useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: string; reason: string }) =>
      voidPoPaymentAPI(locationId!, paymentId, reason),
    onSuccess: () => {
      invalidate()
      toast.success('Payment voided')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to void the payment')),
  })
}

/** Completed asset services with a balance to pay, optionally of one asset vendor. */
export const usePayableAssetServices = (assetVendorId?: string, enabled = true) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.payableServices, locationId, assetVendorId ?? null],
    queryFn: () => getPayableAssetServicesAPI(locationId!, assetVendorId),
    enabled: !!locationId && enabled,
  })
}

/** The payments made against one asset service. */
export const useAssetServicePayments = (serviceLogId: string | null | undefined) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEYS.servicePayments, locationId, serviceLogId],
    queryFn: () => getAssetServicePaymentsAPI(locationId!, serviceLogId!),
    enabled: !!locationId && !!serviceLogId,
  })
}

export const useVoidAssetServicePayment = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateRegister()
  return useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: string; reason: string }) =>
      voidAssetServicePaymentAPI(locationId!, paymentId, reason),
    onSuccess: () => {
      invalidate()
      toast.success('Payment voided')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to void the payment')),
  })
}
