import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ManageCategoriesDialog from './ManageCategoriesDialog'

const createMutate = vi.fn()

vi.mock('@/hooks/react-query/pettyCash', () => ({
  usePettyCashCategories: () => ({
    isLoading: false,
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
          { id: 'c2', name: 'Misc', isActive: true, departmentId: null, department: null },
          {
            id: 'c3',
            name: 'Admin',
            isActive: true,
            isSystem: true,
            departmentId: 'd9',
            department: { id: 'd9', name: 'Admin' },
          },
        ],
        departments: [{ id: 'd1', name: 'Housekeeping' }],
      },
    },
  }),
  useCreatePettyCashCategory: () => ({ mutate: createMutate, isPending: false }),
  useUpdatePettyCashCategory: () => ({ mutate: vi.fn(), isPending: false }),
  useDeletePettyCashCategory: () => ({ mutate: vi.fn(), isPending: false }),
}))

describe('ManageCategoriesDialog', () => {
  afterEach(cleanup)
  beforeEach(() => createMutate.mockReset())

  it('lists only the categories the user made, not the ones from departments', () => {
    render(<ManageCategoriesDialog open onOpenChange={() => undefined} canCreate canUpdate canDelete />)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Supplies')).toBeInTheDocument()
    expect(within(dialog).queryByText('Admin')).not.toBeInTheDocument()
    expect(within(dialog).getByText('Misc')).toBeInTheDocument()
    expect(within(dialog).queryByText('Housekeeping')).not.toBeInTheDocument()
    expect(within(dialog).queryByText(/no department/i)).not.toBeInTheDocument()
  })

  it('adds a category by name alone', async () => {
    const user = userEvent.setup()
    render(<ManageCategoriesDialog open onOpenChange={() => undefined} canCreate canUpdate canDelete />)
    await user.type(screen.getByLabelText('New category name'), 'Stationery')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(createMutate.mock.calls[0]![0]).toEqual({ name: 'Stationery' })
  })
})
