import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResidentPettyCashEntry } from '@/lib/types/residentPettyCash'
import { ResidentPettyCashEntryModal } from './ResidentPettyCashEntryModal'

const createMutate = vi.fn()
const updateMutate = vi.fn()

vi.mock('@/hooks/react-query/residentPettyCash', () => ({
  useCreateResidentPettyCashEntry: () => ({ mutate: createMutate, isPending: false }),
  useUpdateResidentPettyCashEntry: () => ({ mutate: updateMutate, isPending: false }),
}))

const entry: ResidentPettyCashEntry = {
  id: 'e1',
  residentId: 'r1',
  locationId: 'l1',
  date: '2026-12-10T00:00:00.000Z',
  amount: '250.00',
  type: 'DEDUCT',
  category: 'Laundry & Room Services',
  description: 'Laundry bill',
  proofUrl: null,
  isDeleted: false,
  deletionReason: null,
  createdAt: '2026-12-10T00:00:00.000Z',
}

describe('ResidentPettyCashEntryModal', () => {
  afterEach(cleanup)

  beforeEach(() => {
    createMutate.mockReset()
    updateMutate.mockReset()
  })

  it('blocks a new entry that has no amount, category or description', async () => {
    const user = userEvent.setup()
    render(<ResidentPettyCashEntryModal residentId="r1" open onOpenChange={() => undefined} />)
    await user.click(screen.getByRole('button', { name: 'Add Entry' }))

    expect(await screen.findByText('Amount is required')).toBeInTheDocument()
    // The placeholder reads the same, so look for the error paragraph.
    expect(screen.getAllByText('Select a category').some((el) => el.tagName === 'P')).toBe(true)
    expect(screen.getByText('Description is required')).toBeInTheDocument()
    expect(createMutate).not.toHaveBeenCalled()
  })

  it('tells the user that added money is billed, but not when spending it', async () => {
    const user = userEvent.setup()
    render(<ResidentPettyCashEntryModal residentId="r1" open onOpenChange={() => undefined} />)
    expect(screen.queryByText(/is billed to the resident/i)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add money' }))
    expect(screen.getByText(/is billed to the resident/i)).toBeInTheDocument()
  })

  it('saves an edited entry with the new amount and the rest unchanged', async () => {
    const user = userEvent.setup()
    render(<ResidentPettyCashEntryModal residentId="r1" open entry={entry} onOpenChange={() => undefined} />)

    const amount = screen.getByLabelText(/amount/i)
    await user.clear(amount)
    await user.type(amount, '300')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(updateMutate).toHaveBeenCalledTimes(1))
    expect(updateMutate.mock.calls[0]![0]).toMatchObject({
      id: 'e1',
      input: {
        date: '2026-12-10',
        amount: 300,
        type: 'DEDUCT',
        category: 'Laundry & Room Services',
        description: 'Laundry bill',
        proof: null,
      },
    })
  })
})
