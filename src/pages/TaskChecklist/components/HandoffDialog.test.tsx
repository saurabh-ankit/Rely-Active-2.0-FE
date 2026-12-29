import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const handOff = vi.fn()
vi.mock('@/hooks/react-query/taskChecklist', () => ({
  useTaskHandoffCandidatesQuery: () => ({
    data: [
      {
        id: 'u1',
        username: 'rajat',
        email: 'rajat@x.in',
        profile: { firstName: 'Rajat', lastName: 'Patidar' },
        roles: ['Operational Staff'],
      },
      { id: 'u2', username: 'meena', email: null, profile: { firstName: 'Meena', lastName: null }, roles: ['Admin'] },
    ],
    isLoading: false,
    isError: false,
  }),
  useHandOffTaskMutation: () => ({ mutate: handOff, isPending: false }),
}))

import type { TaskOccurrence } from '@/lib/types/taskChecklist'
import { HandoffDialog } from './HandoffDialog'

const occurrence = {
  id: 'o1',
  checklist: { id: 'c1', title: 'Birthday party' },
  department: { id: 'd1', name: 'Event' },
} as unknown as TaskOccurrence

describe('HandoffDialog', () => {
  afterEach(cleanup)

  it('lists the department with role tags and only hands off once someone is picked', () => {
    handOff.mockClear()
    const onClose = vi.fn()
    render(<HandoffDialog occurrence={occurrence} open onClose={onClose} />)

    expect(screen.getByText('Operational Staff')).toBeTruthy()
    const button = screen.getByRole('button', { name: 'Hand off' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)

    fireEvent.click(screen.getByRole('checkbox', { name: /Rajat Patidar/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Meena/ }))
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: ' please cover ' } })
    expect(button.textContent).toBe('Hand off to 2')
    fireEvent.click(button)

    expect(handOff).toHaveBeenCalledTimes(1)
    expect(handOff.mock.calls[0]![0]).toEqual({ id: 'o1', userIds: ['u1', 'u2'], note: 'please cover' })
  })
})
