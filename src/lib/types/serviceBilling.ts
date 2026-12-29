import type { InvoiceStatus } from './billing'

export type ServiceExecutionType = 'IN_HOUSE' | 'THIRD_PARTY' | 'BOTH'
export type ServiceChargeType = 'INCLUDED' | 'CHARGEABLE'
export type MaterialChargeType = 'CHARGEABLE' | 'NON_CHARGEABLE'
export type ServiceBillingCycle = 'IMMEDIATE' | 'MONTHLY'
export type ServicePayer = 'CLIENT' | 'RESIDENT'
export type CommissionType = 'PERCENTAGE' | 'FIXED'
export type VendorSettlementCycle = 'PER_TRANSACTION' | 'PERIODIC'

/** How a service is billed. */
export interface ServiceBillingTerms {
  executionType: ServiceExecutionType
  serviceChargeType: ServiceChargeType
  defaultServiceAmount: number | null
  materialChargeType: MaterialChargeType
  billingCycle: ServiceBillingCycle
  paymentResponsibility: ServicePayer
  commissionEnabled: boolean
  commissionType: CommissionType | null
  commissionValue: number | null
  vendorSettlement: VendorSettlementCycle
  /** null = the petty cash category of the ticket's own job category. */
  pettyCashCategoryId: string | null
}

export interface ServiceBillingRule extends ServiceBillingTerms {
  id: string
  /** null = the property default. */
  jobCategoryId: string | null
  updatedAt: string
}

export interface DepartmentOption {
  id: string
  name: string
  departmentId: string
  departmentName: string
}

export interface ServiceBillingSettings {
  defaultRule: ServiceBillingRule | null
  /** What applies while there is no default rule. */
  fallback: ServiceBillingTerms
  overrides: ServiceBillingRule[]
  jobCategories: DepartmentOption[]
}

/** What a rule chooses. The server fills in the other terms, which only tickets raised earlier may differ in. */
export type RuleChoices = Pick<
  ServiceBillingTerms,
  'executionType' | 'defaultServiceAmount' | 'billingCycle' | 'commissionEnabled' | 'commissionType' | 'commissionValue'
>

export interface ServiceBillingRuleInput extends RuleChoices {
  jobCategoryId: string | null
  reason?: string
}

/** Settings of a rule, and details of outsourced staff. */
export type HistoryField =
  | keyof ServiceBillingTerms
  | 'employmentType'
  | 'agencyName'
  | 'gstNumber'
  | 'upiId'
  | 'bankAccountName'
  | 'bankAccountNumber'
  | 'bankIfsc'

export interface ServiceBillingChange {
  changeId: string
  label: string
  action: 'CREATED' | 'UPDATED' | 'REMOVED'
  reason: string | null
  performedByName: string
  at: string
  changes: { field: HistoryField; oldValue: string | null; newValue: string | null }[]
}

export interface ServiceBillingHistory {
  items: ServiceBillingChange[]
  pagination: { total: number; page: number; limit: number; totalPages: number }
}

export type TicketChargeType = 'SERVICE' | 'CONSUMABLE' | 'REPLACEMENT' | 'PURCHASE'

export interface TicketCharge {
  id: string
  chargeType: TicketChargeType
  description: string
  quantity: number
  unitPrice: number
  /** Negative on a correction that lowers an invoiced charge. */
  amount: number
  payer: ServicePayer
  suppliedByVendor: boolean
  /** DRAFT: an admin still has to confirm it. */
  status: 'DRAFT' | 'CONFIRMED' | 'WAIVED'
  waiverReason: string | null
  /** The invoiced charge this one corrects. */
  adjustsChargeId: string | null
  /** On a live invoice: locked. */
  isInvoiced: boolean
  /** The service charge set in Service Billing: it cannot be removed or waived. */
  isFixed: boolean
  createdAt: string
}

/** The billing rule this ticket was raised under, and who is doing the work. */
export interface TicketBillingInfo {
  executionType: ServiceExecutionType
  serviceChargeType: ServiceChargeType
  defaultServiceAmount: number | null
  materialChargeType: MaterialChargeType
  /** IMMEDIATE: invoiced on its own as soon as the ticket closes. */
  billingCycle: ServiceBillingCycle
  paymentResponsibility: ServicePayer
  /** Set when the assigned person is outsourced. */
  outsourced: { agencyName: string | null } | null
  /** False for a common area ticket nobody can be billed for. */
  hasBill: boolean
}

export interface TicketInvoice {
  id: string
  invoiceNumber: string
  unitId: string
  status: InvoiceStatus
}

/** What the outsourced person earns from the ticket, before GST. */
export interface TicketSettlement {
  /** The ticket is not closed yet: what the charges entered so far would come to. */
  isEstimate: boolean
  vendorUserId: string
  serviceAmount: number
  /** Materials they supplied; paid in full. */
  materialAmount: number
  commissionType: CommissionType | null
  commissionValue: number | null
  commissionAmount: number
  payableAmount: number
  paidAmount: number
  /** Put back into petty cash from what the resident paid. */
  recoveredAmount: number
  settlementCycle: VendorSettlementCycle
  status: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID'
  vendorBillNumber: string | null
  vendorBillUrl: string | null
}

export interface TicketSettlementEntry {
  id: string
  /** RECOVERY: a resident's payment put back into petty cash; negative when a correction took some out. */
  type: 'PAYMENT' | 'RECOVERY'
  amount: number
  entryDate: string
  paymentMode: 'CASH' | 'UPI' | null
  referenceNumber: string | null
  notes: string | null
}

/** Everything needed to pay them. */
export interface TicketSettlementDetails {
  ticket: { id: string; ticketNumber: string; title: string }
  settlement: TicketSettlement
  vendor: {
    name: string
    agencyName: string | null
    gstNumber: string | null
    upiId: string | null
    bankAccountName: string | null
    bankAccountNumber: string | null
    bankIfsc: string | null
  }
  entries: TicketSettlementEntry[]
  /** The department's petty cash categories, with what each holds now. */
  categories: { id: string; name: string; departmentId: string | null; departmentName: string; balance: number }[]
  defaultCategoryId: string | null
  /** A payment that is waiting for approval, or null. */
  pendingAmount: number | null
}

/** How an outsourced person is paid, for one ticket or many. */
export interface VendorPayInput {
  paymentMode: 'CASH' | 'UPI'
  paymentDate: string
  categoryId: string
  referenceNumber: string
  vendorBillNumber: string
  notes: string
  bill: File | null
}

export interface PayTicketVendorInput extends VendorPayInput {
  amount: number
}

/** What every charge change answers with. */
export interface TicketCharging {
  invoiceAmount: number | string | null
  isInvoiced: boolean
  billing: TicketBillingInfo | null
  charges: TicketCharge[]
  /** The live invoices these charges are on. */
  invoices: TicketInvoice[]
  /** Null for in-house work. */
  settlement: TicketSettlement | null
}

export interface TicketChargeInput {
  chargeType: TicketChargeType
  description: string
  quantity: number
  unitPrice: number
  suppliedByVendor: boolean
  payer?: ServicePayer
}

export interface TicketChargeChange {
  changeId: string
  label: string
  action: 'CREATED' | 'UPDATED' | 'REMOVED'
  reason: string | null
  performedByName: string
  at: string
  changes: { field: string; oldValue: string | null; newValue: string | null }[]
}

export type LedgerVendor = TicketSettlementDetails['vendor']
export type PettyCashChoice = TicketSettlementDetails['categories'][number]

/** One outsourced person at the property. Amounts are before GST. */
export interface VendorAccount {
  vendorUserId: string
  name: string
  agencyName: string | null
  /** In the chosen dates. */
  tickets: number
  earned: number
  commission: number
  paid: number
  /** Owed now, whatever the dates. */
  owed: number
  overpaid: number
  /** Closed tickets that can be paid now. */
  dueTickets: number
  oldestDue: string | null
}

export interface VendorAccounts {
  people: VendorAccount[]
  totals: { earned: number; commission: number; paid: number; owed: number }
}

export interface StatementRow {
  type: 'WORK' | 'PAYMENT'
  /** The ticket, or the payment. */
  id: string
  day: string
  earned: number
  paid: number
  /** Owed after this row. */
  balance: number
  tickets: { id: string; ticketNumber: string; title: string; amount: number }[]
  serviceAmount?: number
  commissionAmount?: number
  materialAmount?: number
  paymentMode?: 'CASH' | 'UPI' | null
  referenceNumber?: string | null
  notes?: string | null
}

export interface VendorStatement {
  vendor: LedgerVendor & { userId: string }
  opening: number
  rows: StatementRow[]
  earned: number
  paid: number
  closing: number
}

export interface DueTicket {
  settlementId: string
  ticketId: string
  ticketNumber: string
  title: string
  closedOn: string
  payableAmount: number
  paidAmount: number
  owed: number
  settlementCycle: VendorSettlementCycle
  /** A payment for it is waiting for approval. */
  awaitingApproval: boolean
}

/** The tickets of one department, which are paid from its own petty cash. */
export interface DueGroup {
  key: string
  departmentName: string
  vendor: LedgerVendor
  categories: PettyCashChoice[]
  defaultCategoryId: string | null
  tickets: DueTicket[]
}

export interface VendorDues {
  vendor: { userId: string; name: string }
  groups: DueGroup[]
  /** Unpaid tickets that were reopened. */
  reopened: number
}

export interface SettleVendorInput extends VendorPayInput {
  settlementIds: string[]
  /** What the tickets came to on screen; refused when that changed. */
  total: number
}
