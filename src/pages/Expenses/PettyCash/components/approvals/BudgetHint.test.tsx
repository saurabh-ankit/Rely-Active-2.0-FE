import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BudgetHint from './BudgetHint'

const mocks = vi.hoisted(() => ({ isSuperAdmin: false }))

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ isSuperAdmin: mocks.isSuperAdmin }) }))
vi.mock('@/hooks/react-query/expenseApproval', () => ({
  useExpenseBudgets: () => ({
    data: [
      { departmentId: 'event', expenseLimit: 15000, availableAmount: 30000, isActive: true },
      { departmentId: 'off', expenseLimit: 1, availableAmount: 0, isActive: false },
    ],
  }),
}))

describe('BudgetHint', () => {
  beforeEach(() => {
    mocks.isSuperAdmin = false
  })
  afterEach(cleanup)

  it('shows what the department has when the expense is within its rules', () => {
    render(<BudgetHint departmentId="event" departmentName="Event" amount={10000} />)
    expect(screen.getByText(/Event: ₹30,000.00 available, up to ₹15,000.00 per expense/)).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('warns that an expense over the per-expense limit is sent for approval', () => {
    render(<BudgetHint departmentId="event" departmentName="Event" amount={16000} />)
    expect(screen.getByRole('status')).toHaveTextContent(/more than the ₹15,000.00 per-expense limit for Event/i)
    expect(screen.getByRole('status')).toHaveTextContent(/sent to your Reports to for approval/)
    expect(screen.getByRole('status')).not.toHaveTextContent(/available/)
  })

  it('names both reasons when both are broken', () => {
    render(<BudgetHint departmentId="event" departmentName="Event" amount={35000} />)
    expect(screen.getByRole('status')).toHaveTextContent(/per-expense limit and more than the ₹30,000.00 available/)
  })

  it('says nothing for a department without a budget, a switched-off one, or no department', () => {
    const { container, rerender } = render(<BudgetHint departmentId="other" amount={99999} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<BudgetHint departmentId="off" amount={99999} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<BudgetHint departmentId={null} amount={99999} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('says nothing to a Super Admin, who is never held', () => {
    mocks.isSuperAdmin = true
    const { container } = render(<BudgetHint departmentId="event" amount={99999} />)
    expect(container).toBeEmptyDOMElement()
  })
})
