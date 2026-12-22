import { format, parseISO } from 'date-fns'
import type { PettyCashPaymentMode, PettyCashUserRef } from '@/lib/types/pettyCash'

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })

/** ₹7,83,500.00 */
export const formatCurrencyINR = (value: number | string | null | undefined): string => {
  const amount = typeof value === 'string' ? parseFloat(value) : (value ?? 0)
  return inr.format(Number.isFinite(amount) ? amount : 0)
}

/** The calendar date of a stored timestamp (the date, not the local time of day). */
export const formatDateDisplay = (value: string | null | undefined): string => {
  if (!value) return '—'
  try {
    return format(parseISO(value.slice(0, 10)), 'dd MMM yyyy')
  } catch {
    return '—'
  }
}

export const PAYMENT_MODE_LABELS: Record<PettyCashPaymentMode, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  DD: 'DD',
  CHEQUE: 'Cheque',
  CARD: 'Card',
  NET_BANKING: 'Net banking',
  OTHER: 'Other',
}

export const PAYMENT_MODES = Object.keys(PAYMENT_MODE_LABELS) as PettyCashPaymentMode[]

/** Only these modes move the physical petty cash balance (mirrors the backend summary rule). */
export const BALANCE_PAYMENT_MODES: PettyCashPaymentMode[] = ['CASH', 'UPI']

export const userDisplayName = (user: PettyCashUserRef | null | undefined): string => {
  if (!user) return '—'
  const name = `${user.profile?.firstName ?? ''} ${user.profile?.lastName ?? ''}`.trim()
  return name || user.username || user.email || '—'
}

export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024
export const ACCEPTED_RECEIPT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
