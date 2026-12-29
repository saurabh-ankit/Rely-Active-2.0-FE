import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PettyCashEntryModal from './PettyCashEntryModal'

const createMutate = vi.hoisted(() => vi.fn())

vi.mock('@/hooks/react-query/vendorPayment', () => ({
  useVendorPaymentOptions: () => ({ data: { data: { residents: [{ id: 'r1', name: 'Saroj Devi' }], vendors: [] } } }),
}))

// The budget warning has its own test; it needs the signed-in user and the budgets query.
vi.mock('./approvals/BudgetHint', () => ({ default: () => null }))

vi.mock('@/hooks/react-query/pettyCash', () => ({
  usePettyCashCategories: () => ({
    data: {
      data: {
        categories: [
          {
            id: 'c1',
            name: 'Supplies',
            isActive: true,
            departmentId: 'd1',
            department: { id: 'd1', name: 'Housekeeping' },
          },
        ],
        departments: [],
      },
    },
  }),
  useCreatePettyCashEntry: () => ({ mutate: createMutate, isPending: false }),
  useUpdatePettyCashEntry: () => ({ mutate: vi.fn(), isPending: false }),
}))

describe('PettyCashEntryModal', () => {
  afterEach(cleanup)

  it('asks how a spend was paid, but not when money is added', async () => {
    const user = userEvent.setup()
    render(<PettyCashEntryModal open onOpenChange={() => undefined} />)

    // Opens on "Deduct (spent)".
    expect(screen.getByText('Payment mode')).toBeInTheDocument()
    expect(screen.getByLabelText('Reference number')).toBeInTheDocument()
    expect(screen.getByLabelText('Paid to (vendor)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add money' }))
    expect(screen.queryByText('Payment mode')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Reference number')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Paid to (vendor)')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Deduct (spent)' }))
    expect(screen.getByLabelText('Paid to (vendor)')).toBeInTheDocument()
  })

  it('shows the picked department and category in the dropdown, not the placeholder', async () => {
    const user = userEvent.setup()
    render(<PettyCashEntryModal open onOpenChange={() => undefined} />)

    expect(screen.getByText('Departments and Categories')).toBeInTheDocument()
    expect(screen.getByText('Select a department and category')).toBeInTheDocument()

    await user.click(screen.getByText('Select a department and category'))
    await user.click(await screen.findByRole('option', { name: 'Supplies' }))

    expect(screen.queryByText('Select a department and category')).not.toBeInTheDocument()
    expect(screen.getByText('Housekeeping › Supplies')).toBeInTheDocument()
  })

  it('offers a resident and a bill price on a spend only', async () => {
    const user = userEvent.setup()
    render(<PettyCashEntryModal open onOpenChange={() => undefined} />)

    expect(screen.getByText('Resident (Optional)')).toBeInTheDocument()
    expect(screen.getByLabelText(/Price to Resident \(Bill\)/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add money' }))
    expect(screen.queryByLabelText(/Price to Resident \(Bill\)/)).not.toBeInTheDocument()
    expect(screen.queryByText('Resident (Optional)')).not.toBeInTheDocument()
  })

  it('asks for a resident when a bill price is entered, and bills the pair together', async () => {
    createMutate.mockClear()
    const user = userEvent.setup()
    render(<PettyCashEntryModal open onOpenChange={() => undefined} />)

    await user.type(screen.getByLabelText(/Amount/), '100')
    await user.type(screen.getByLabelText(/Description/), 'Medicine for resident')
    await user.click(screen.getByText('Select a department and category'))
    await user.click(await screen.findByRole('option', { name: 'Supplies' }))
    await user.type(screen.getByLabelText(/Price to Resident \(Bill\)/), '120')

    await user.click(screen.getByRole('button', { name: 'Add Entry' }))
    expect(await screen.findByText('Resident required')).toBeInTheDocument()
    expect(createMutate).not.toHaveBeenCalled()

    await user.click(screen.getByPlaceholderText('Search to associate a resident...'))
    await user.click(await screen.findByRole('option', { name: 'Saroj Devi' }))
    await user.click(screen.getByRole('button', { name: 'Add Entry' }))

    expect(createMutate).toHaveBeenCalledTimes(1)
    expect(createMutate.mock.calls[0]![0]).toMatchObject({ type: 'DEDUCT', residentId: 'r1', priceToResident: 120 })
  })
})
