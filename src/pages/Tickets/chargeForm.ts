import { FIELD_LABELS, displayValue } from '@/pages/ServiceBilling/ruleForm'
import type {
  HistoryField,
  PettyCashChoice,
  ServicePayer,
  TicketBillingInfo,
  TicketCharge,
  TicketChargeChange,
  TicketChargeInput,
  TicketChargeType,
  TicketSettlement,
  VendorPayInput,
} from '@/lib/types/serviceBilling'
import type { Ticket } from '@/lib/types'
import { useState } from 'react'

export const CHARGE_TYPES: [TicketChargeType, string][] = [
  ['SERVICE', 'Service charge'],
  ['CONSUMABLE', 'Consumable'],
  ['REPLACEMENT', 'Replacement'],
  ['PURCHASE', 'Purchase'],
]

export const chargeTypeLabel = (type: string) => CHARGE_TYPES.find(([key]) => key === type)?.[1] ?? type

export const rupees = (value: number) =>
  `${value < 0 ? '−' : ''}₹${Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Colours of a status pill. */
export const TONES = {
  grey: 'bg-gray-100 text-gray-700',
  amber: 'bg-amber-100 text-amber-800',
  blue: 'bg-blue-50 text-[#005390]',
  green: 'bg-emerald-50 text-emerald-700',
}

/** One line as typed. */
export interface ChargeForm {
  /** For React; a saved line uses its id. */
  key: string
  id?: string
  chargeType: TicketChargeType
  description: string
  quantity: string
  unitPrice: string
  suppliedByVendor: boolean
  /** Set in Service Billing: it cannot be removed or turned into a material. */
  isFixed: boolean
}

let lastKey = 0
export const newLine = (chargeType: TicketChargeType, values: Partial<ChargeForm> = {}): ChargeForm => ({
  key: `new-${++lastKey}`,
  chargeType,
  description: '',
  quantity: '1',
  unitPrice: '',
  suppliedByVendor: false,
  isFixed: false,
  ...values,
})

export const lineOf = (charge: TicketCharge): ChargeForm => ({
  key: charge.id,
  id: charge.id,
  chargeType: charge.chargeType,
  description: charge.description,
  quantity: String(charge.quantity),
  unitPrice: String(charge.unitPrice),
  suppliedByVendor: charge.suppliedByVendor,
  isFixed: charge.isFixed,
})

/** Included in maintenance: a service charge is only possible to pay an outsourced person. */
export const canChargeService = (billing: TicketBillingInfo) =>
  billing.serviceChargeType === 'CHARGEABLE' || !!billing.outsourced

export const residentCanPay = (billing: TicketBillingInfo, type: TicketChargeType) =>
  billing.hasBill &&
  (type === 'SERVICE' ? billing.serviceChargeType === 'CHARGEABLE' : billing.materialChargeType === 'CHARGEABLE')

export const defaultPayer = (billing: TicketBillingInfo, type: TicketChargeType): ServicePayer =>
  residentCanPay(billing, type) ? billing.paymentResponsibility : 'CLIENT'

const hasService = (charges: TicketCharge[]) => charges.some((c) => c.chargeType === 'SERVICE')

/** The lines a completion starts with: what staff entered already, else the rule's default service charge. */
export function startingLines(ticket: Pick<Ticket, 'billing' | 'charges' | 'invoiceAmount'>): ChargeForm[] {
  const { billing, charges = [] } = ticket
  if (!billing) return []
  const entered = charges.filter((c) => c.status === 'DRAFT').map(lineOf)
  if (!canChargeService(billing)) return entered
  const single = charges.length === 0 ? Number(ticket.invoiceAmount) : 0
  const amount = single || (hasService(charges) ? null : billing.defaultServiceAmount)
  if (!amount) return entered
  return [newLine('SERVICE', { description: 'Service', unitPrice: String(amount), isFixed: !single }), ...entered]
}

/** What the billing rule means for whoever enters charges. */
export function ruleHint(billing: TicketBillingInfo): string {
  const service =
    billing.serviceChargeType === 'INCLUDED'
      ? billing.outsourced
        ? 'The service is included in maintenance, so the client pays the service charge.'
        : 'The service is included in maintenance, so only materials can be charged.'
      : null
  const materials =
    billing.materialChargeType === 'NON_CHARGEABLE'
      ? 'Materials are not charged to the resident; the client pays.'
      : null
  const client =
    billing.hasBill && billing.paymentResponsibility === 'CLIENT' && !service && !materials
      ? 'The client pays for this service, not the resident.'
      : null
  const nobody = billing.hasBill ? null : 'This ticket has no flat or resident, so the client pays.'
  return nobody ?? [service, materials, client].filter(Boolean).join(' ')
}

const DECIMAL = /^\d+(\.\d{1,2})?$/

export type LineErrors = Partial<Record<'description' | 'quantity' | 'unitPrice', string>>

export function validateLine(line: ChargeForm): LineErrors {
  const errors: LineErrors = {}
  const check = (value: string, max: number) => DECIMAL.test(value.trim()) && Number(value) > 0 && Number(value) <= max
  if (!line.description.trim()) errors.description = 'Say what this is for'
  if (!check(line.quantity, 9999)) errors.quantity = 'Enter a quantity above 0'
  if (!check(line.unitPrice, 9999999)) errors.unitPrice = 'Enter a price above 0'
  return errors
}

export const lineTotal = (line: Pick<ChargeForm, 'quantity' | 'unitPrice'>) => {
  const total = Number(line.quantity) * Number(line.unitPrice)
  return Number.isFinite(total) ? Math.round((total + Number.EPSILON) * 100) / 100 : 0
}

export const toInput = (
  line: ChargeForm,
  billing: TicketBillingInfo,
  payer?: ServicePayer,
): TicketChargeInput & { id?: string } => ({
  ...(line.id ? { id: line.id } : {}),
  chargeType: line.chargeType,
  description: line.description.trim(),
  quantity: Number(line.quantity),
  unitPrice: Number(line.unitPrice),
  suppliedByVendor: !!billing.outsourced && line.chargeType !== 'SERVICE' && line.suppliedByVendor,
  ...(payer ? { payer } : {}),
})

/** What the resident is billed for the ticket. */
export const residentPays = (charges: TicketCharge[]) =>
  charges.filter((c) => c.payer === 'RESIDENT' && c.status !== 'WAIVED').reduce((sum, c) => sum + c.amount, 0)

/** An invoiced charge with the corrections made to it so far. */
export const amountNow = (charge: TicketCharge, charges: TicketCharge[]) =>
  charges.filter((c) => c.adjustsChargeId === charge.id).reduce((sum, c) => sum + c.amount, charge.amount)

type BilledTicket = Pick<Ticket, 'status' | 'billing'>

/** Its resident charges go on an invoice of their own when it closes. */
export const billedOnClose = ({ status, billing }: BilledTicket) =>
  billing?.billingCycle === 'IMMEDIATE' && status !== 'CLOSED' && status !== 'CANCELLED'

/** Closing it asks whether the resident pays now or with the monthly bill. */
export const asksHowToPay = (ticket: BilledTicket, residentAmount: number) =>
  billedOnClose(ticket) && !!ticket.billing?.hasBill && residentAmount > 0

/** NOW: a bill of its own. MONTHLY: on the next monthly bill; an outsourced person is paid from petty cash meanwhile. */
export type ResidentPaysChoice = 'NOW' | 'MONTHLY'

/** The bill of a pay-per-job ticket that a payment can still be recorded on. */
export const payableInvoice = ({ billing, invoices = [] }: Pick<Ticket, 'billing' | 'invoices'>) =>
  billing?.billingCycle === 'IMMEDIATE'
    ? invoices.find((i) => ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'].includes(i.status))
    : undefined

const isOpen = (status: Ticket['status']) => ['OPEN', 'IN_PROGRESS', 'ON_HOLD'].includes(status)

/** The rule's usual service charge that starting or completing the work will put on the ticket, or null. */
export function usualChargeToCome(ticket: BilledTicket & Pick<Ticket, 'charges' | 'invoiceAmount'>): number | null {
  const { status, billing, charges = [], invoiceAmount } = ticket
  if (!billing || !isOpen(status) || hasService(charges)) return null
  if (billing.serviceChargeType === 'INCLUDED' || (charges.length === 0 && Number(invoiceAmount) > 0)) return null
  return billing.defaultServiceAmount || null
}

/** With a service charge on the ticket, only extras are left to add. */
export const addChargeLabel = (charges: TicketCharge[]) => (hasService(charges) ? 'Add materials' : 'Add charge')

/** Said while a ticket has no charges and none is coming by itself. */
export const noChargesText = ({ status }: Pick<Ticket, 'status'>) =>
  isOpen(status)
    ? 'No charges yet. Enter the amount when completing the ticket.'
    : 'No charges. The resident will not be billed for this ticket.'

/** A closed ticket with charges added since its invoice, or whose invoice could not be made. */
export const canInvoiceNow = ({ status, billing, charges = [] }: BilledTicket & Pick<Ticket, 'charges'>) =>
  status === 'CLOSED' &&
  billing?.billingCycle === 'IMMEDIATE' &&
  billing.hasBill &&
  residentPays(charges.filter((c) => c.status === 'CONFIRMED' && !c.isInvoiced)) > 0

export function chargeStatus(
  charge: TicketCharge,
  ticket: BilledTicket,
): { label: string; tone: 'grey' | 'amber' | 'blue' | 'green' } {
  if (charge.status === 'WAIVED') return { label: 'Waived', tone: 'grey' }
  if (charge.status === 'DRAFT') return { label: 'To confirm', tone: 'amber' }
  if (charge.isInvoiced) return { label: 'Invoiced', tone: 'green' }
  return charge.payer === 'RESIDENT'
    ? { label: billedOnClose(ticket) ? 'Invoiced when the ticket closes' : 'On the next bill', tone: 'blue' }
    : { label: 'Client pays', tone: 'grey' }
}

/** Why this person cannot be given the ticket, or null when they can. */
export function assignProblem(executionType: string | undefined, outsourced: boolean): string | null {
  if (executionType === 'IN_HOUSE' && outsourced) return 'This service is in-house only'
  if (executionType === 'THIRD_PARTY' && !outsourced) return 'This service is for outsourced staff only'
  return null
}

const FIELDS: Record<string, string> = {
  chargeType: 'Type',
  description: 'Description',
  quantity: 'Quantity',
  unitPrice: 'Price',
  amount: 'Amount',
  payer: 'Paid by',
  suppliedByVendor: 'Supplied by the outsourced person',
  status: 'Status',
  commissionAmount: 'Commission kept',
  payableAmount: 'Owed to the outsourced person',
  paidAmount: 'Paid to the outsourced person',
}
const MONEY_FIELDS = ['amount', 'unitPrice', 'commissionAmount', 'payableAmount', 'paidAmount']
const VALUES: Record<string, string> = {
  RESIDENT: 'Resident',
  CLIENT: 'Client',
  DRAFT: 'To confirm',
  CONFIRMED: 'Confirmed',
  WAIVED: 'Waived',
  true: 'Yes',
  false: 'No',
}

/** One saved change as a sentence: "Amount: ₹1,000.00 → ₹900.00 · Status: …". */
export function describeChange(item: TicketChargeChange) {
  const show = (field: string, value: string | null) => {
    if (value === null) return '–'
    if (MONEY_FIELDS.includes(field)) return rupees(Number(value))
    if (field === 'chargeType') return chargeTypeLabel(value)
    if (field in FIELDS) return field === 'description' || field === 'quantity' ? value : (VALUES[value] ?? value)
    return displayValue(field as HistoryField, value)
  }
  return item.changes
    .map(({ field, oldValue, newValue }) => {
      const label = FIELDS[field] ?? FIELD_LABELS[field as HistoryField] ?? field
      if (item.action === 'CREATED') return `${label}: ${show(field, newValue)}`
      if (item.action === 'REMOVED') return `${label}: ${show(field, oldValue)}`
      return `${label}: ${show(field, oldValue)} → ${show(field, newValue)}`
    })
    .join(' · ')
}

/** Rupees with at most 2 decimals. */
const MONEY = /^\d{1,8}(\.\d{1,2})?$/

const round = (value: number) => Math.round(value * 100) / 100

/** What is still to be paid; below zero when a correction left the person overpaid. */
export const leftToPay = (s: Pick<TicketSettlement, 'payableAmount' | 'paidAmount'>) =>
  round(s.payableAmount - s.paidAmount)

export const commissionLabel = ({ commissionType, commissionValue }: TicketSettlement) =>
  commissionType === 'PERCENTAGE' ? `Commission (${commissionValue}%)` : 'Commission'

export function settlementStatus(s: TicketSettlement): { label: string; tone: 'grey' | 'amber' | 'blue' | 'green' } {
  if (s.isEstimate) return { label: 'Owed once the ticket closes', tone: 'grey' }
  if (leftToPay(s) < 0) return { label: 'Overpaid', tone: 'amber' }
  if (s.payableAmount === 0) return { label: 'Nothing to pay', tone: 'grey' }
  if (s.status === 'PAID') return { label: 'Paid from petty cash', tone: 'green' }
  return s.status === 'PARTIALLY_PAID'
    ? { label: 'Partly paid', tone: 'blue' }
    : { label: 'Not paid yet', tone: 'amber' }
}

type Status = { label: string; tone: 'grey' | 'amber' | 'blue' | 'green' }

/** Where the resident's side of a closed ticket stands: which bill it is on, and whether that is paid. */
export function residentStatus(ticket: Pick<Ticket, 'billing' | 'charges' | 'invoices' | 'settlement'>): Status {
  const { billing, charges = [], invoices = [], settlement } = ticket
  const amount = residentPays(charges)
  const bill = billing?.billingCycle === 'IMMEDIATE' ? 'Separate bill' : 'Monthly bill'
  if (amount <= 0) return { label: 'Nothing to pay', tone: 'grey' }
  const unbilled = residentPays(charges.filter((c) => !c.isInvoiced))
  if (settlement && settlement.recoveredAmount >= amount) return { label: `${bill}: paid`, tone: 'green' }
  if (!invoices.length) return { label: `${bill}: not billed yet`, tone: 'amber' }
  if (unbilled <= 0 && invoices.every((i) => i.status === 'PAID')) return { label: `${bill}: paid`, tone: 'green' }
  return invoices.some((i) => i.status === 'PAID' || i.status === 'PARTIALLY_PAID')
    ? { label: `${bill}: partly paid`, tone: 'blue' }
    : { label: `${bill}: not paid yet`, tone: 'amber' }
}

/** What a department's petty cash categories hold together. */
export const departmentCash = (categories: PettyCashChoice[], departmentId: string | null) =>
  round(categories.filter((c) => c.departmentId === departmentId).reduce((sum, c) => sum + c.balance, 0))

export function amountError(amount: string, left: number, balance: number | undefined): string | null {
  const typed = amount.trim()
  if (!MONEY.test(typed) || Number(typed) <= 0) return 'Enter an amount above 0'
  if (Number(typed) > left) return `Only ${rupees(left)} is left to pay`
  if (balance !== undefined && Number(typed) > balance) return `This petty cash category has ${rupees(balance)}`
  return null
}

const today = () => new Date().toLocaleDateString('en-CA')

/** The details of a payment to an outsourced person, for one ticket or many. */
export function usePaymentDetails(initial: { categoryId: string; vendorBillNumber?: string | null }) {
  const [details, setDetails] = useState<VendorPayInput>({
    paymentMode: 'CASH',
    paymentDate: today(),
    categoryId: initial.categoryId,
    referenceNumber: '',
    vendorBillNumber: initial.vendorBillNumber ?? '',
    notes: '',
    bill: null,
  })
  const set = (changes: Partial<VendorPayInput>) => setDetails((current) => ({ ...current, ...changes }))
  const cleaned = (): VendorPayInput => ({
    ...details,
    referenceNumber: details.referenceNumber.trim(),
    vendorBillNumber: details.vendorBillNumber.trim(),
    notes: details.notes.trim(),
  })
  return { details, set, cleaned }
}
