import type {
  ExpenseApprovalReason,
  ExpenseApprovalRequest,
  ExpenseApprovalSource,
  ExpenseApprovalStatus,
} from '@/lib/types/expenseApproval'
import { formatCurrencyINR } from '../../constants'

export const STATUS_LABEL: Record<ExpenseApprovalStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}

export const STATUS_STYLE: Record<ExpenseApprovalStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-700',
  APPROVED: 'bg-emerald-50 text-emerald-700',
  REJECTED: 'bg-rose-50 text-rose-700',
}

export const SOURCE_LABEL: Record<ExpenseApprovalSource, string> = {
  PETTY_CASH: 'Petty cash',
  VENDOR_PAYMENT: 'Expense',
  PO_PAYMENT: 'Purchase order payment',
  SERVICE_PAYMENT: 'Asset service payment',
  TICKET_PAYMENT: 'Outsourced staff payment',
}

/** Why it was held, in the person's words, with the numbers it was held against. */
export const reasonText = (
  reason: ExpenseApprovalReason,
  request: Pick<ExpenseApprovalRequest, 'limitSnapshot' | 'availableSnapshot'>,
): string =>
  reason === 'LIMIT_EXCEEDED'
    ? `More than the spending limit${request.limitSnapshot == null ? '' : ` of ${formatCurrencyINR(request.limitSnapshot)}`}`
    : `More than the ${formatCurrencyINR(request.availableSnapshot)} available`

/** Short chip text for the list. */
export const reasonChip = (reason: ExpenseApprovalReason): string =>
  reason === 'LIMIT_EXCEEDED' ? 'Over limit' : 'Not enough cash'
