import type {
  HistoryField,
  RuleChoices,
  ServiceBillingCycle,
  ServiceBillingRuleInput,
} from '@/lib/types/serviceBilling'

/** The form keeps numbers as typed text. */
export type RuleForm = Omit<RuleChoices, 'defaultServiceAmount' | 'commissionValue'> & {
  defaultServiceAmount: string
  commissionValue: string
}

/** Includes settings that rules no longer have: the change history still names them. */
export const OPTIONS = {
  executionType: [
    ['BOTH', 'In-house and outsourced staff'],
    ['IN_HOUSE', 'In-house staff only'],
    ['THIRD_PARTY', 'Outsourced staff only'],
  ],
  serviceChargeType: [
    ['INCLUDED', 'Included in maintenance'],
    ['CHARGEABLE', 'Chargeable'],
  ],
  materialChargeType: [
    ['CHARGEABLE', 'Charged separately'],
    ['NON_CHARGEABLE', 'Not charged to the resident'],
  ],
  billingCycle: [
    ['IMMEDIATE', 'When the ticket is closed'],
    ['MONTHLY', 'On the monthly bill'],
  ],
  paymentResponsibility: [
    ['RESIDENT', 'Resident'],
    ['CLIENT', 'Client'],
  ],
  commissionType: [
    ['PERCENTAGE', 'Percentage'],
    ['FIXED', 'Fixed amount'],
  ],
  vendorSettlement: [
    ['PER_TRANSACTION', 'Per ticket'],
    ['PERIODIC', 'Periodic'],
  ],
} as const

export const FIELD_LABELS: Record<HistoryField, string> = {
  executionType: 'Done by',
  serviceChargeType: 'Service charge',
  defaultServiceAmount: 'Usual service charge',
  materialChargeType: 'Materials',
  billingCycle: 'Billed',
  paymentResponsibility: 'Paid by',
  commissionEnabled: 'Commission',
  commissionType: 'Commission type',
  commissionValue: 'Commission value',
  vendorSettlement: 'Outsourced staff paid',
  pettyCashCategoryId: 'Petty cash category',
  employmentType: 'Employment',
  agencyName: 'Agency',
  gstNumber: 'GST number',
  upiId: 'UPI ID',
  bankAccountName: 'Account holder',
  bankAccountNumber: 'Account number',
  bankIfsc: 'IFSC code',
}

const rupees = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/** A stored value as people read it: "Outsourced staff only", "On", "₹500". */
export function displayValue(field: HistoryField, value: string | null): string {
  if (value === null) return '–'
  if (field === 'employmentType') return value === 'OUTSOURCED' ? 'Outsourced' : 'In-house'
  if (field === 'commissionEnabled') return value === 'true' ? 'On' : 'Off'
  if (field === 'defaultServiceAmount') return rupees(Number(value))
  const options = (OPTIONS as Record<string, readonly (readonly [string, string])[]>)[field]
  return options?.find(([key]) => key === value)?.[1] ?? value
}

export function commissionText(terms: RuleChoices): string {
  if (!terms.commissionEnabled || terms.commissionValue === null) return 'None'
  return terms.commissionType === 'PERCENTAGE' ? `${terms.commissionValue}%` : rupees(terms.commissionValue)
}

/** The ways a resident can be charged. */
export const CHARGING: { cycle: ServiceBillingCycle; label: string; hint: string }[] = [
  {
    cycle: 'IMMEDIATE',
    label: 'Resident pays per job',
    hint: 'The service and materials get a bill of their own when the ticket is closed.',
  },
  {
    cycle: 'MONTHLY',
    label: 'Added to monthly bill',
    hint: 'The service and materials go on the resident’s next monthly bill.',
  },
]

export const chargingOf = (terms: Pick<RuleChoices, 'billingCycle'>) =>
  CHARGING.find((c) => c.cycle === terms.billingCycle)!

/** Who does the work and what is kept from outsourced jobs. */
export function staffText(terms: RuleChoices): string {
  const parts = [displayValue('executionType', terms.executionType)]
  if (usesVendors(terms)) {
    if (!terms.commissionEnabled) parts.push('No commission')
    else parts.push(terms.commissionValue ? `${commissionText(terms)} commission` : 'Commission not entered')
  }
  return parts.join(' · ')
}

export const toForm = (terms: RuleChoices): RuleForm => ({
  executionType: terms.executionType,
  defaultServiceAmount: terms.defaultServiceAmount === null ? '' : String(terms.defaultServiceAmount),
  billingCycle: terms.billingCycle,
  commissionEnabled: terms.commissionEnabled,
  commissionType: terms.commissionType,
  commissionValue: terms.commissionValue === null ? '' : String(terms.commissionValue),
})

const MONEY = /^\d{1,7}(\.\d{1,2})?$/

export const usesVendors = (form: Pick<RuleForm, 'executionType'>) => form.executionType !== 'IN_HOUSE'

export type RuleErrors = Partial<
  Record<'jobCategoryId' | 'defaultServiceAmount' | 'commissionValue' | 'reason', string>
>

/** True when saving would change the commission of a rule that already exists. */
export function changesCommission(saved: RuleChoices | null, form: RuleForm): boolean {
  if (!saved) return false
  const on = usesVendors(form) && form.commissionEnabled
  if (on !== saved.commissionEnabled) return true
  return on && (form.commissionType !== saved.commissionType || Number(form.commissionValue) !== saved.commissionValue)
}

export function validateRule(form: RuleForm, needsReason: boolean, reason: string): RuleErrors {
  const errors: RuleErrors = {}
  const service = form.defaultServiceAmount.trim()
  if (service && !MONEY.test(service)) {
    errors.defaultServiceAmount = 'Enter an amount with at most 2 decimals'
  }
  if (usesVendors(form) && form.commissionEnabled) {
    const value = form.commissionValue.trim()
    if (!MONEY.test(value) || Number(value) <= 0) errors.commissionValue = 'Enter a commission greater than 0'
    else if (form.commissionType === 'PERCENTAGE' && Number(value) > 100) {
      errors.commissionValue = 'Commission cannot be more than 100%'
    }
  }
  if (needsReason && !reason.trim()) errors.reason = 'Enter a reason for changing the commission'
  return errors
}

/** What is sent. A commission that cannot apply is cleared. */
export function toInput(form: RuleForm, jobCategoryId: string | null, reason: string): ServiceBillingRuleInput {
  const commission = usesVendors(form) && form.commissionEnabled
  const service = form.defaultServiceAmount.trim()
  return {
    ...form,
    jobCategoryId,
    defaultServiceAmount: service ? Number(service) : null,
    commissionEnabled: commission,
    commissionType: commission ? form.commissionType : null,
    commissionValue: commission ? Number(form.commissionValue) : null,
    ...(reason.trim() ? { reason: reason.trim() } : {}),
  }
}
