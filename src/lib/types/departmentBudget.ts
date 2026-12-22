/** A department's budget at one property (nothing set yet reads as no limit and 0 available). */
export interface DepartmentBudget {
  departmentId: string
  locationId: string
  exists: boolean
  /** The largest single expense that needs no approval; null = no limit. */
  expenseLimit: number | null
  /** Money left for the department; negative once an over-budget expense was approved. */
  availableAmount: number
  isActive: boolean
}

/** One row of the budgets list for a property (the Departments table). */
export interface DepartmentBudgetSummary {
  id: string
  departmentId: string
  locationId: string
  expenseLimit: number | null
  availableAmount: number
  isActive: boolean
}

export type DepartmentFundsKind = 'TOP_UP' | 'ADJUSTMENT'

export interface SaveDepartmentBudgetInput {
  departmentId: string
  locationId: string
  /** null = no limit. */
  expenseLimit: number | null
  /** Turns the budget checks on or off for this department at the property. */
  isActive?: boolean
}

export interface ChangeDepartmentFundsInput {
  departmentId: string
  locationId: string
  kind: DepartmentFundsKind
  /** TOP_UP is more than zero; ADJUSTMENT can be negative. */
  amount: number
  note?: string
}

export type BudgetTransactionType = 'TOP_UP' | 'ADJUSTMENT' | 'EXPENSE' | 'REVERSAL'

export interface BudgetTransaction {
  id: string
  type: BudgetTransactionType
  /** Signed: money in is positive, money out is negative. */
  amount: number
  balanceAfter: number
  sourceType: string | null
  sourceId: string | null
  requestId: string | null
  note: string | null
  createdAt: string
  createdByName: string | null
}

export interface BudgetTransactionsPage {
  items: BudgetTransaction[]
  pagination: { total: number; page: number; limit: number; totalPages: number; hasMore: boolean }
}
