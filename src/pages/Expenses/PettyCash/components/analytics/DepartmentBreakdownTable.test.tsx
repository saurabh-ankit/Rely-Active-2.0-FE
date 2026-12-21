import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DepartmentAnalytics } from '@/lib/types/pettyCash'
import DepartmentBreakdownTable from './DepartmentBreakdownTable'

const dept = (label: string, added: number, expense: number, residentAdded = 0, vendor = 0): DepartmentAnalytics => ({
  key: label.toLowerCase(),
  label,
  added,
  expense,
  residentAdded,
  net: added + residentAdded - expense,
  expenseSplit: { pettyCash: expense - vendor, vendor },
})

const departments = [
  dept('Event', 45000, 20750, 0, 250),
  dept('Concierge', 30000, 6100, 9441.52),
  dept('Amenities', 233, 10100),
  dept('Housekeeping', 0, 5550),
]
const totals = { added: 75233, expense: 42500, residentAdded: 9441.52, net: 42174.52 }

afterEach(cleanup)

const renderTable = (props: Partial<Parameters<typeof DepartmentBreakdownTable>[0]> = {}) =>
  render(
    <DepartmentBreakdownTable
      departments={departments}
      totals={totals}
      selected={null}
      onSelect={vi.fn()}
      {...props}
    />,
  )

const names = () =>
  screen
    .getAllByRole('row')
    .map((r) => r.getAttribute('aria-label')?.split(':')[0])
    .filter(Boolean)

describe('DepartmentBreakdownTable', () => {
  it('shows each department with the three measures, the net and how much of the funds were spent', () => {
    renderTable()
    const event = screen.getByRole('row', { name: /Event/ })
    expect(within(event).getByText('₹45,000.00')).toBeTruthy()
    expect(within(event).getByText('₹20,750.00')).toBeTruthy()
    expect(within(event).getByText('incl. ₹250.00 vendor')).toBeTruthy()
    expect(within(event).getByText('₹24,250.00')).toBeTruthy()
    expect(within(event).getByText('46%')).toBeTruthy()
    expect(within(screen.getByRole('row', { name: /Concierge/ })).getByText('₹9,441.52')).toBeTruthy()
  })

  it('flags overspending: a share above 100%, and "No funds" when there were none', () => {
    renderTable()
    expect(within(screen.getByRole('row', { name: /Amenities/ })).getByText('4335%')).toBeTruthy()
    expect(within(screen.getByRole('row', { name: /Housekeeping/ })).getByText('No funds')).toBeTruthy()
  })

  it('has a footer with the totals of every department and the overall share spent', () => {
    renderTable()
    expect(screen.getByText('All departments')).toBeTruthy()
    expect(screen.getByText('₹75,233.00')).toBeTruthy()
    expect(screen.getByText('50.2% overall spent')).toBeTruthy()
  })

  it('filters to the overspent or the healthy departments, with their counts', () => {
    renderTable()
    expect(screen.getByRole('button', { name: 'All (4)' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Overspent / Deficit (2)' }))
    expect(names()).toEqual(['Amenities', 'Housekeeping'])
    fireEvent.click(screen.getByRole('button', { name: 'Healthy (2)' }))
    expect(names()).toEqual(['Event', 'Concierge'])
  })

  it('searches by name and says when nothing matches', () => {
    renderTable()
    fireEvent.change(screen.getByLabelText('Search department'), { target: { value: 'conc' } })
    expect(names()).toEqual(['Concierge'])
    fireEvent.change(screen.getByLabelText('Search department'), { target: { value: 'zzz' } })
    expect(screen.getByText('No departments match the current filter.')).toBeTruthy()
  })

  it('sorts by a column, and the other way on a second click', () => {
    renderTable()
    const net = screen.getByRole('button', { name: /^Net/ })
    fireEvent.click(net)
    expect(names()).toEqual(['Amenities', 'Housekeeping', 'Event', 'Concierge'])
    expect(net.closest('th')?.getAttribute('aria-sort')).toBe('ascending')
    fireEvent.click(net)
    expect(names()).toEqual(['Concierge', 'Event', 'Housekeeping', 'Amenities'])
    expect(net.closest('th')?.getAttribute('aria-sort')).toBe('descending')
  })

  it('selects a department on click and on Enter', () => {
    const onSelect = vi.fn()
    renderTable({ onSelect })
    fireEvent.click(screen.getByRole('row', { name: /Amenities/ }))
    expect(onSelect).toHaveBeenLastCalledWith('amenities')
    fireEvent.keyDown(screen.getByRole('row', { name: /Event/ }), { key: 'Enter' })
    expect(onSelect).toHaveBeenLastCalledWith('event')
  })
})
