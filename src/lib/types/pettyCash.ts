export type PettyCashType = 'ADD' | 'DEDUCT'

export type PettyCashPaymentMode = 'CASH' | 'UPI' | 'DD' | 'CHEQUE' | 'CARD' | 'NET_BANKING' | 'OTHER'

export type PettyCashAllocationMode = 'SINGLE_CATEGORY' | 'SPLIT_BY_PERCENTAGE'

export type PettyCashSourceType = 'MANUAL' | 'PO_PAYMENT' | 'SERVICE_PAYMENT' | 'TICKET_PAYMENT' | 'TICKET_RECOVERY'

export interface PettyCashUserRef {
  id: string
  email?: string | null
  username?: string | null
  profile?: { firstName: string; lastName: string | null } | null
}

export type ResidentDueStatus = 'NOT_BILLED' | 'BILLED' | 'PARTLY_RECEIVED' | 'RECEIVED'

/** What a resident has to pay back for an expense, and how far that has come. Amounts are without GST. */
export interface ResidentDue {
  status: ResidentDueStatus
  amount: number
  billed: number
  received: number
  flats: string[]
  residents: string[]
  invoices: { id: string; invoiceNumber: string; unitId: string }[]
  /** How many expenses it is for: one petty cash payment can cover several. */
  expenses: number
}

export interface PettyCashEntry {
  id: string
  locationId: string
  /** ISO timestamp; only the calendar date matters. */
  date: string
  amount: number | string
  type: PettyCashType
  /** The category name when the entry was booked. */
  category: string
  categoryId: string | null
  /** The department of the category when the entry was booked; null = general. */
  departmentId?: string | null
  department?: { id: string; name: string } | null
  allocationMode: PettyCashAllocationMode
  /** Shared by the rows of one split entry. */
  allocationGroupId: string | null
  categoryPercentage: number | string | null
  description: string
  sourceType: PettyCashSourceType
  paymentMode: PettyCashPaymentMode
  referenceNumber: string | null
  otherThanPOVendor: string | null
  /** A spend can be billed to a resident: who, and the price to bill (blank = billed at cost). */
  residentId: string | null
  priceToResident: number | string | null
  resident?: { id: string; firstName: string; lastName: string | null } | null
  /** On a resident's invoice already: can no longer be changed. */
  invoiced?: boolean
  /** The uploaded receipt. */
  pdfUrl: string | null
  /** Numbers of the purchase orders this entry paid (PO payments only). */
  poNumbers?: string[]
  /** The expense this spend belongs to; it is changed there. */
  expense?: { id: string; paymentNumber: string } | null
  /** Set on a spend a resident is charged for. */
  residentDue?: ResidentDue | null
  isDeleted: boolean
  deletionReason: string | null
  createdAt: string
  createdByUser?: PettyCashUserRef | null
  deletedByUser?: PettyCashUserRef | null
}

export interface PettyCashDepartment {
  id: string
  name: string
  code?: string
}

export interface PettyCashCategory {
  id: string
  locationId: string
  /** The department it belongs to; null = general (any department). */
  departmentId?: string | null
  department?: PettyCashDepartment | null
  /** Made from the Departments settings; not managed in the Categories popup. */
  isSystem?: boolean
  name: string
  isActive: boolean
  /** What the category holds now: money added, less spends in cash or UPI. */
  balance?: number
  createdAt: string
}

export interface PettyCashCategoryBalance {
  category: string
  departmentId?: string | null
  departmentName?: string | null
  totalAdded: number
  totalDeducted: number
  totalNonPettyCashRecorded: number
  balance: number
}

export interface PettyCashSummary {
  totalEntries: number
  totalAddedEntries: number
  totalDeductedEntries: number
  totalAdded: number
  totalDeducted: number
  totalNonPettyCashRecorded: number
  totalOverallExpenses: number
  balance: number
}

/** One department of "Balance by department", with its categories. */
export interface DepartmentBalanceGroup {
  /** The department id, or 'general'. */
  key: string
  label: string
  /** Most money added first. */
  categories: PettyCashCategoryBalance[]
  totalAdded: number
  totalDeducted: number
  balance: number
}

/** A page of departments; `hasMore` says whether scrolling further should load another. */
export interface PettyCashDepartmentBalancesPage {
  departments: DepartmentBalanceGroup[]
  pagination: PettyCashPagination & { hasMore: boolean }
}

/** One department of the Analytics tab. */
export interface DepartmentAnalytics {
  /** The department id, or 'general'. */
  key: string
  label: string
  /** Budget added to the department (petty cash ADD entries). */
  added: number
  /** Petty cash spent plus vendor payments made outside petty cash. */
  expense: number
  /** What residents paid for the department's services. */
  residentAdded: number
  /** added + residentAdded − expense */
  net: number
  expenseSplit: { pettyCash: number; vendor: number }
}

export interface AnalyticsTotals {
  added: number
  expense: number
  residentAdded: number
  net: number
}

export interface AnalyticsTrendPoint {
  /** YYYY-MM */
  month: string
  added: number
  expense: number
  residentAdded: number
}

export interface PettyCashAnalytics {
  totals: AnalyticsTotals
  departments: DepartmentAnalytics[]
  trend: AnalyticsTrendPoint[]
}

export interface PettyCashAnalyticsParams {
  /** YYYY-MM-DD */
  startDate?: string
  endDate?: string
  /** A department id, or 'general'. */
  departmentId?: string
}

export interface PettyCashPagination {
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface PettyCashQueryParams {
  page?: number
  limit?: number
  type?: PettyCashType
  /** YYYY-MM-DD */
  startDate?: string
  endDate?: string
  categoryId?: string
  /** A department id, or 'general' for entries with no department. */
  departmentId?: string
  paymentMode?: PettyCashPaymentMode
  residentDue?: ResidentDueStatus
  search?: string
}

export interface CategoryDistribution {
  categoryId: string
  percentage: number
}

/** What the entry form submits (sent as multipart so the receipt can go with it). */
export interface PettyCashEntryInput {
  /** YYYY-MM-DD */
  date: string
  amount: number
  type: PettyCashType
  description: string
  paymentMode: PettyCashPaymentMode
  referenceNumber?: string
  otherThanPOVendor?: string
  /** Bill the spend to this resident ('' takes it off). */
  residentId?: string
  /** What to bill the resident, when not the cost ('' = at cost). Needs a resident. */
  priceToResident?: number | ''
  /** One category. */
  categoryId?: string
  /** Two or more: the amount is split (equally, or by `categoryDistributions`). */
  categoryIds?: string[]
  categoryDistributions?: CategoryDistribution[]
  receipt?: File | null
}

/** What the category endpoints return: the categories, and the departments they can be placed under. */
export interface PettyCashCategoriesPayload {
  categories: PettyCashCategory[]
  departments: PettyCashDepartment[]
}

export interface PettyCashCategoryInput {
  name?: string
  /** A department id; null moves it to general. Leave out to keep it as it is. */
  departmentId?: string | null
  isActive?: boolean
}
