export type ExpenseApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type ExpenseApprovalReason = 'LIMIT_EXCEEDED' | 'BUDGET_EXCEEDED'
export type ExpenseApprovalSource =
  'PETTY_CASH' | 'VENDOR_PAYMENT' | 'PO_PAYMENT' | 'SERVICE_PAYMENT' | 'TICKET_PAYMENT'
export type ExpenseApprovalScope = 'mine' | 'assigned' | 'all'

export interface ExpensePerson {
  id: string
  name: string | null
}

/** An expense held until the requester's Reports to approves or rejects it. */
export interface ExpenseApprovalRequest {
  id: string
  locationId: string
  status: ExpenseApprovalStatus
  sourceType: ExpenseApprovalSource
  amount: number
  reasons: ExpenseApprovalReason[]
  /** The department's per-expense limit when it was raised; null = none. */
  limitSnapshot: number | null
  availableSnapshot: number
  summary: string
  department: { id: string; name: string }
  requester: ExpensePerson
  /** The requester's Reports to; null = the property's admins decide. */
  approver: ExpensePerson | null
  decidedBy: ExpensePerson | null
  decidedAt: string | null
  decisionNote: string | null
  resultEntityType: string | null
  resultEntityId: string | null
  createdAt: string
  /** Can the signed-in person approve or reject it now? */
  canDecide: boolean
  /** The expense as it was entered (only when one request is opened). */
  payload?: Record<string, unknown>
}

export interface ExpenseApprovalsPage {
  items: ExpenseApprovalRequest[]
  pagination: { total: number; page: number; limit: number; totalPages: number; hasMore: boolean }
  counts: { minePending: number; assignedPending: number; allPending: number }
}

export interface ExpenseApprovalQueryParams {
  scope: ExpenseApprovalScope
  status?: ExpenseApprovalStatus
  search?: string
  /** Requested on or after / on or before this day (YYYY-MM-DD). */
  from?: string
  to?: string
  page?: number
  limit?: number
}

/** What the server returns (HTTP 202) when an expense is held for approval instead of recorded. */
export interface ApprovalRequiredResult {
  approvalRequired: true
  request: ExpenseApprovalRequest
}

/** A department's limit and available amount at the property, for the warning on the entry forms. */
export interface ExpenseBudgetInfo {
  departmentId: string
  expenseLimit: number | null
  availableAmount: number
  isActive: boolean
}
