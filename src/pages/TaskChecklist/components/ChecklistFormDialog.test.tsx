import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const create = vi.fn()
const scope = vi.hoisted(() => ({
  value: { all: true, departments: [] } as { all: boolean; departments: Array<{ id: string; name: string }> },
}))

vi.mock('@/hooks/react-query/rbac', () => ({
  useDepartmentsQuery: () => ({ data: [{ id: 'd1', name: 'Housekeeping', code: 'HK' }] }),
}))
vi.mock('@/hooks/react-query/user', () => ({ useUsersQuery: () => ({ data: [], isLoading: false }) }))
vi.mock('@/hooks/react-query/taskChecklist', () => ({
  useCreateTaskChecklistMutation: () => ({ mutate: create, isPending: false }),
  useUpdateTaskChecklistMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useTaskScopeQuery: () => ({ data: scope.value }),
}))
vi.mock('@/hooks/useLocation', () => ({
  useLocationContext: () => ({
    selectedLocationId: 'p1',
    selectedLocationName: 'MyHome',
    accessibleLocations: [
      { id: 'p1', property_name: 'MyHome' },
      { id: 'p2', property_name: 'Other Home' },
    ],
  }),
}))

import { ChecklistFormDialog } from './ChecklistFormDialog'

const departmentDropdown = () => document.getElementById('tc-dept') as HTMLButtonElement

describe('ChecklistFormDialog', () => {
  afterEach(cleanup)
  // jsdom has no layout, so no scrollIntoView
  Element.prototype.scrollIntoView = vi.fn()

  it('shows an error under each empty required field instead of saving', () => {
    create.mockClear()
    render(<ChecklistFormDialog open checklist={null} onClose={() => {}} />)

    // No errors until the first attempt
    expect(screen.queryByText('Title is required')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Create & publish' }))

    expect(screen.getByText('Title is required')).toBeTruthy()
    expect(screen.getByText('Every item needs a title')).toBeTruthy()
    expect(screen.getByText(/Choose who gets this checklist/)).toBeTruthy()
    expect(screen.getByText(/fields need attention/)).toBeTruthy()
    expect(create).not.toHaveBeenCalled()
  })

  it('clears an error as soon as the field is fixed', () => {
    render(<ChecklistFormDialog open checklist={null} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create & publish' }))
    expect(screen.getByText('Title is required')).toBeTruthy()

    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Pest control' } })
    expect(screen.queryByText('Title is required')).toBeNull()
  })

  it('lets a draft be saved without assignees', () => {
    create.mockClear()
    render(<ChecklistFormDialog open checklist={null} onClose={() => {}} />)
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Draft list' } })
    fireEvent.change(screen.getByLabelText('Item 1 title'), { target: { value: 'Step one' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Publish now/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('lets a Super Admin pick any department, without offering other properties', () => {
    scope.value = { all: true, departments: [] }
    render(<ChecklistFormDialog open checklist={null} onClose={() => {}} />)
    fireEvent.click(departmentDropdown())
    fireEvent.click(screen.getByRole('checkbox', { name: 'Housekeeping' }))
    expect(departmentDropdown().textContent).toBe('Housekeeping')
    expect(screen.queryByText('Other Home')).toBeNull()
  })

  it('limits a department admin to their own department', () => {
    scope.value = { all: false, departments: [{ id: 'ev', name: 'Event' }] }
    try {
      render(<ChecklistFormDialog open checklist={null} onClose={() => {}} />)
      expect(departmentDropdown().textContent).toBe('Event')
      fireEvent.click(departmentDropdown())
      expect(screen.getByRole('checkbox', { name: 'Event' })).toBeTruthy()
      expect(screen.queryByRole('checkbox', { name: 'Housekeeping' })).toBeNull()
      expect(screen.queryByText('Other Home')).toBeNull()
    } finally {
      scope.value = { all: true, departments: [] }
    }
  })

  it('starts a checklist that begins today at the next valid time, and flags a time that has passed straight away', () => {
    // 10:00 UTC is 15:30 in India
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T10:00:00Z') })
    try {
      render(<ChecklistFormDialog open checklist={null} onClose={() => {}} />)
      const opens = screen.getByLabelText(/^Opens at/) as HTMLInputElement
      expect(opens.value).toBe('15:35')
      expect(opens.min).toBe('15:30')
      expect(screen.queryByText(/earlier than the current time/)).toBeNull()

      fireEvent.change(opens, { target: { value: '09:00' } })
      expect(screen.getByText('Cannot be earlier than the current time (15:30 IST)')).toBeTruthy()

      fireEvent.change(screen.getByLabelText(/^Due by/), { target: { value: '15:00' } })
      expect(screen.getByText(/Must be later than the current time \(15:30 IST\)/)).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })
})
