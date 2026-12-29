/** A department's spending rules at one property (nothing set yet reads as no limit). */
export interface DepartmentBudget {
  departmentId: string
  locationId: string
  exists: boolean
  /** The largest single expense that needs no approval; null = no limit. */
  expenseLimit: number | null
  /** What the department has available: its petty cash balance ("Balance by department"). Not set here. */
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

export interface SaveDepartmentBudgetInput {
  departmentId: string
  locationId: string
  /** null = no limit. */
  expenseLimit: number | null
  /** Turns the budget checks on or off for this department at the property. */
  isActive?: boolean
}
