import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  getServiceBillingHistoryAPI,
  getServiceBillingSettingsAPI,
  removeServiceBillingRuleAPI,
  saveServiceBillingRuleAPI,
  getVendorAccountsAPI,
  getVendorDuesAPI,
  getVendorStatementAPI,
  type DateRange,
} from '@/lib/services/serviceBillingService'
import { useLocationStore } from '@/lib/stores/locationStore'
import type { ServiceBillingRuleInput } from '@/lib/types/serviceBilling'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

const errorMessage = (error: ApiError, fallback: string) => error?.response?.data?.message || error.message || fallback

const KEY = 'service-billing'

const useLocationId = () => useLocationStore((s) => s.selectedLocationId)

export const useServiceBillingSettings = () => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEY, locationId, 'rules'],
    queryFn: () => getServiceBillingSettingsAPI(locationId!),
    enabled: !!locationId,
  })
}

export const useServiceBillingHistory = (page: number, enabled: boolean) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [KEY, locationId, 'history', page],
    queryFn: () => getServiceBillingHistoryAPI(locationId!, page),
    enabled: enabled && !!locationId,
    // Keep the last page on screen while the next loads, but never another property's.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === locationId ? keepPreviousData(prev) : undefined),
  })
}

export const useSaveServiceBillingRule = () => {
  const locationId = useLocationId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ServiceBillingRuleInput) => saveServiceBillingRuleAPI(locationId!, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [KEY, locationId] })
      toast.success('Billing rule saved')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to save the billing rule')),
  })
}

export const useRemoveServiceBillingRule = () => {
  const locationId = useLocationId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ ruleId, reason }: { ruleId: string; reason: string }) =>
      removeServiceBillingRuleAPI(locationId!, ruleId, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [KEY, locationId] })
      toast.success('Billing rule removed')
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Failed to remove the billing rule')),
  })
}

/** Everything read from the outsourced staff ledger; re-read after any payment (see vendorPayment.ts). */
export const VENDOR_LEDGER_KEY = 'vendor-ledger'

export const useVendorAccounts = (range: DateRange, departmentId: string | null) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [VENDOR_LEDGER_KEY, locationId, 'accounts', departmentId, range],
    queryFn: () => getVendorAccountsAPI(locationId!, { ...range, ...(departmentId && { departmentId }) }),
    enabled: !!locationId,
    placeholderData: (previous, query) => (query?.queryKey[1] === locationId ? keepPreviousData(previous) : undefined),
  })
}

export const useVendorStatement = (vendorUserId: string, range: DateRange) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [VENDOR_LEDGER_KEY, locationId, 'statement', vendorUserId, range],
    queryFn: () => getVendorStatementAPI(locationId!, vendorUserId, range),
    enabled: !!locationId,
    placeholderData: (previous, query) =>
      query?.queryKey[1] === locationId && query.queryKey[3] === vendorUserId ? keepPreviousData(previous) : undefined,
  })
}

export const useVendorDues = (vendorUserId: string) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [VENDOR_LEDGER_KEY, locationId, 'due', vendorUserId],
    queryFn: () => getVendorDuesAPI(locationId!, vendorUserId),
    enabled: !!locationId,
    // Balances move with every payment: never start from an old one.
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
}
