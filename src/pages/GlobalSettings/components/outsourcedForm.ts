import type { DepartmentItem, OutsourcedDetails, OutsourcedInput, UserRoleSummary } from '@/lib/types'

/** The In-house / Outsourced part of an R&M or Concierge role, as typed. */
export interface OutsourcedDraft {
  isOutsourced: boolean
  agencyName: string
  gstNumber: string
  upiId: string
  bankAccountName: string
  bankAccountNumber: string
  bankIfsc: string
  /** RULE: the commission of the property's billing rule applies. */
  commissionType: 'RULE' | 'PERCENTAGE' | 'FIXED'
  commissionValue: string
  commissionReason: string
  /** What is saved now; null when in-house or new. */
  saved: OutsourcedDetails | null
}

export const IN_HOUSE_DRAFT: OutsourcedDraft = {
  isOutsourced: false,
  agencyName: '',
  gstNumber: '',
  upiId: '',
  bankAccountName: '',
  bankAccountNumber: '',
  bankIfsc: '',
  commissionType: 'RULE',
  commissionValue: '',
  commissionReason: '',
  saved: null,
}

const TEXT_FIELDS = ['agencyName', 'gstNumber', 'upiId', 'bankAccountName', 'bankAccountNumber', 'bankIfsc'] as const

export const toOutsourcedDraft = (saved: UserRoleSummary['outsourced']): OutsourcedDraft =>
  saved
    ? {
        ...IN_HOUSE_DRAFT,
        isOutsourced: true,
        ...Object.fromEntries(TEXT_FIELDS.map((f) => [f, saved[f] ?? ''])),
        commissionType: saved.commissionType ?? 'RULE',
        commissionValue: saved.commissionValue == null ? '' : String(saved.commissionValue),
        saved,
      }
    : IN_HOUSE_DRAFT

/** Only departments in the R&M and Concierge workflows have outsourced staff. */
export const canBeOutsourced = (department: Pick<DepartmentItem, 'code' | 'flowCode'> | undefined) =>
  ['RNM', 'CON'].includes((department?.flowCode || department?.code || '').toUpperCase())

const commissionOf = (draft: OutsourcedDraft) =>
  draft.commissionType === 'RULE'
    ? { commissionType: null, commissionValue: null }
    : { commissionType: draft.commissionType, commissionValue: Number(draft.commissionValue) }

/** A changed commission of someone already outsourced needs a reason. */
export function needsCommissionReason(draft: OutsourcedDraft): boolean {
  // Saved without payment details: they were not sent to this user, so nothing can be compared.
  if (!draft.isOutsourced || !draft.saved || draft.saved.commissionType === undefined) return false
  const next = commissionOf(draft)
  return next.commissionType !== draft.saved.commissionType || next.commissionValue !== draft.saved.commissionValue
}

const compact = (value: string) => value.replace(/\s/g, '')

export type OutsourcedErrors = Partial<Record<keyof OutsourcedInput, string>>

/** Same checks as the server. */
export function outsourcedErrors(draft: OutsourcedDraft): OutsourcedErrors {
  const errors: OutsourcedErrors = {}
  if (!draft.isOutsourced) return errors
  const gst = compact(draft.gstNumber).toUpperCase()
  if (gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gst)) {
    errors.gstNumber = 'Enter a valid 15-character GST number'
  }
  const upi = compact(draft.upiId)
  if (upi && !/^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,30}$/.test(upi)) {
    errors.upiId = 'Enter a valid UPI ID, e.g. name@bank'
  }
  const [name, account, ifsc] = [
    draft.bankAccountName.trim(),
    compact(draft.bankAccountNumber),
    compact(draft.bankIfsc).toUpperCase(),
  ]
  if (name || account || ifsc) {
    if (!name) errors.bankAccountName = 'Enter the account holder name'
    if (!/^\d{9,18}$/.test(account)) errors.bankAccountNumber = 'Account number must be 9 to 18 digits'
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) errors.bankIfsc = 'Enter a valid 11-character IFSC code'
  }
  if (draft.commissionType !== 'RULE') {
    const value = draft.commissionValue.trim()
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) errors.commissionValue = 'Enter a commission with at most 2 decimals'
    else if (draft.commissionType === 'PERCENTAGE' && Number(value) > 100) {
      errors.commissionValue = 'Commission cannot be more than 100%'
    }
  }
  if (!errors.commissionValue && needsCommissionReason(draft) && !draft.commissionReason.trim()) {
    errors.commissionReason = 'Enter a reason for changing the commission'
  }
  return errors
}

/**
 * What is sent with the role: details, null for in-house, or nothing for other departments.
 * Payment details this user was not shown are left out, so the server keeps them.
 */
export function toOutsourcedInput(
  draft: OutsourcedDraft,
  department: Pick<DepartmentItem, 'code' | 'flowCode'> | undefined,
): OutsourcedInput | null | undefined {
  if (!canBeOutsourced(department)) return undefined
  if (!draft.isOutsourced) return null
  const input: OutsourcedInput = {}
  for (const field of TEXT_FIELDS) {
    const value = draft[field].trim()
    if (value || !draft.saved || draft.saved[field] !== undefined) input[field] = value || null
  }
  if (draft.commissionType !== 'RULE' || !draft.saved || draft.saved.commissionType !== undefined) {
    Object.assign(input, commissionOf(draft))
  }
  if (needsCommissionReason(draft)) input.commissionReason = draft.commissionReason.trim()
  return input
}
