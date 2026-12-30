import type { PettyCashCategory } from '@/lib/types/pettyCash'
import type {
  VendorAcknowledgementChannel,
  VendorDocumentType,
  VendorFundingSource,
  VendorPaymentStatus,
} from '@/lib/types/vendorPayment'

export const VENDOR_STATUS_LABELS: Record<VendorPaymentStatus, string> = {
  UNPAID: 'Unpaid',
  PARTIALLY_PAID: 'Partially paid',
  UNDER_VERIFICATION: 'Under verification',
  PAID: 'Paid',
}

/** The same where the resident's payment is shown beside it: says that it is the vendor who is paid. */
export const VENDOR_PAID_LABELS: Record<VendorPaymentStatus, string> = {
  UNPAID: 'Vendor to be paid',
  PARTIALLY_PAID: 'Vendor partly paid',
  UNDER_VERIFICATION: 'Under verification',
  PAID: 'Vendor paid',
}

export const VENDOR_STATUS_STYLES: Record<VendorPaymentStatus, string> = {
  UNPAID: 'bg-rose-100 text-rose-700',
  PARTIALLY_PAID: 'bg-amber-100 text-amber-800',
  UNDER_VERIFICATION: 'bg-sky-100 text-sky-700',
  PAID: 'bg-emerald-100 text-emerald-700',
}

export const VENDOR_STATUSES = Object.keys(VENDOR_STATUS_LABELS) as VendorPaymentStatus[]

/** Modes offered on the form; the register may also show older values (Online, Petty cash). */
export const VENDOR_PAYMENT_MODE_LABELS: Record<string, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CHEQUE: 'Cheque',
  DD: 'DD',
  CARD: 'Card',
  NET_BANKING: 'Net banking',
  ONLINE: 'Online',
  PETTY_CASH: 'Petty cash',
  OTHER: 'Other',
}

export const VENDOR_FORM_PAYMENT_MODES = ['CASH', 'UPI', 'CHEQUE', 'DD', 'CARD', 'NET_BANKING', 'OTHER'] as const

export const FUNDING_SOURCE_LABELS: Record<VendorFundingSource, string> = {
  BANK_EXTERNAL: 'Bank / external',
  PETTY_CASH: 'Petty cash',
}

export const ACKNOWLEDGEMENT_LABELS: Record<VendorAcknowledgementChannel, string> = {
  NOT_SHARED: 'Not shared',
  MANUAL: 'Shared manually',
  OTHER: 'Shared (other)',
  WHATSAPP: 'WhatsApp',
  EMAIL: 'Email',
}

export const DOCUMENT_TYPE_LABELS: Record<VendorDocumentType, string> = {
  BILL: 'Bill',
  RECEIPT: 'Receipt',
  OTHER: 'Other',
}

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024
export const MAX_DOCUMENTS = 10
export const ACCEPTED_DOCUMENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]

/** What the server stores as the vendor of an expense entered without one (the second: older petty cash entries). */
export const isNoVendorName = (name: string | null | undefined) =>
  !name || name === 'Direct expense' || name === 'Direct / Petty Cash Expense'

/** What the DEDUCT-from-petty-cash rule counts as moving the balance (cash or UPI). */
export const isBalanceMode = (mode: string | null | undefined) =>
  mode === 'CASH' || mode === 'UPI' || mode === 'PETTY_CASH'

export const residentName = (r: { firstName: string; lastName: string | null } | null | undefined) =>
  r ? `${r.firstName} ${r.lastName ?? ''}`.trim() : '—'

/** A category as the petty cash a payment is taken from (nothing to say while its balance is unknown). */
export const cashOf = (category: PettyCashCategory): { name: string; balance: number } | null =>
  category.balance === undefined ? null : { name: category.name, balance: category.balance }
