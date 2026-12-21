import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DepartmentBalanceGroup, PettyCashCategoryBalance, PettyCashSummary } from '@/lib/types/pettyCash'
import DepartmentSidebar from './DepartmentSidebar'

const row = (category: string, department: string, added: number, deducted = 0): PettyCashCategoryBalance => ({
  category,
  departmentId: `d-${department}`,
  departmentName: department,
  totalAdded: added,
  totalDeducted: deducted,
  totalNonPettyCashRecorded: 0,
  balance: added - deducted,
})

const group = (label: string, categories: PettyCashCategoryBalance[]): DepartmentBalanceGroup => ({
  key: `d-${label}`,
  label,
  categories,
  totalAdded: categories.reduce((sum, c) => sum + c.totalAdded, 0),
  totalDeducted: categories.reduce((sum, c) => sum + c.totalDeducted, 0),
  balance: categories.reduce((sum, c) => sum + c.balance, 0),
})

const summary = {
  totalEntries: 3,
  totalAddedEntries: 2,
  totalDeductedEntries: 1,
  totalAdded: 40000,
  totalDeducted: 1000,
  balance: 39000,
} as unknown as PettyCashSummary

const concierge = group('Concierge', [row('Fuel', 'Concierge', 32000, 1000), row('Tips', 'Concierge', 8000)])

/** A stand-in for the browser's IntersectionObserver that the test can fire by hand. */
let observers: Array<{ callback: IntersectionObserverCallback; disconnect: ReturnType<typeof vi.fn> }> = []
class FakeObserver {
  disconnect = vi.fn()
  constructor(callback: IntersectionObserverCallback) {
    observers.push({ callback, disconnect: this.disconnect })
  }
  observe = vi.fn()
  unobserve = vi.fn()
  takeRecords = () => []
}
const reachEnd = () =>
  act(() => {
    observers.at(-1)!.callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
  })

beforeEach(() => {
  observers = []
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('DepartmentSidebar', () => {
  it('picks a department when its card is clicked, and opens its breakdown', () => {
    const onSelect = vi.fn()
    render(
      <DepartmentSidebar
        summary={summary}
        departments={[concierge]}
        isLoading={false}
        selected={null}
        onSelect={onSelect}
      />,
    )
    expect(screen.queryByText('Fuel')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Filter by Concierge' }))
    expect(onSelect).toHaveBeenCalledWith('d-Concierge', 'Concierge')
    expect(screen.getByText('Fuel')).toBeTruthy()
    expect(screen.getByText('3% used')).toBeTruthy()
  })

  it('goes back to all departments from the selected card or the all card', () => {
    const onSelect = vi.fn()
    render(
      <DepartmentSidebar
        summary={summary}
        departments={[concierge]}
        isLoading={false}
        selected="d-Concierge"
        onSelect={onSelect}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Filter by Concierge' }))
    expect(onSelect).toHaveBeenLastCalledWith(null)
    fireEvent.click(screen.getByRole('button', { name: /All Departments/ }))
    expect(onSelect).toHaveBeenLastCalledWith(null)
  })

  it('opens the breakdown without picking the department', () => {
    const onSelect = vi.fn()
    render(
      <DepartmentSidebar
        summary={summary}
        departments={[concierge]}
        isLoading={false}
        selected={null}
        onSelect={onSelect}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Breakdown/ }))
    expect(onSelect).not.toHaveBeenCalled()
    expect(screen.getByText('Tips')).toBeTruthy()
  })

  it('counts all the departments, not just the ones loaded so far', () => {
    render(
      <DepartmentSidebar
        summary={summary}
        departments={[concierge]}
        total={11}
        isLoading={false}
        selected={null}
        onSelect={vi.fn()}
      />,
    )
    expect(screen.getByText('11 departments')).toBeTruthy()
  })
})

describe('DepartmentSidebar lazy loading', () => {
  it('loads the next page when the end of the list scrolls into view, and not before', () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    const onLoadMore = vi.fn()
    render(
      <DepartmentSidebar
        summary={summary}
        departments={[concierge]}
        hasNextPage
        onLoadMore={onLoadMore}
        isLoading={false}
        selected={null}
        onSelect={vi.fn()}
      />,
    )
    expect(onLoadMore).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Load more departments' })).toBeNull()

    reachEnd()
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it('does not watch the end of the list when there is nothing more, or a page is already loading', () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    const base = { summary, departments: [concierge], isLoading: false, selected: null, onSelect: vi.fn() }
    const { rerender } = render(<DepartmentSidebar {...base} hasNextPage={false} onLoadMore={vi.fn()} />)
    expect(observers).toHaveLength(0)

    rerender(<DepartmentSidebar {...base} hasNextPage isFetchingNextPage onLoadMore={vi.fn()} />)
    expect(observers).toHaveLength(0)
    expect(screen.getByRole('status', { name: 'Loading more departments' })).toBeTruthy()
  })

  it('offers a retry instead of looping when loading more failed', () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    const onLoadMore = vi.fn()
    render(
      <DepartmentSidebar
        summary={summary}
        departments={[concierge]}
        hasNextPage
        loadMoreFailed
        onLoadMore={onLoadMore}
        isLoading={false}
        selected={null}
        onSelect={vi.fn()}
      />,
    )
    expect(observers).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it('falls back to a Load more button where IntersectionObserver does not exist', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    const onLoadMore = vi.fn()
    render(
      <DepartmentSidebar
        summary={summary}
        departments={[concierge]}
        hasNextPage
        onLoadMore={onLoadMore}
        isLoading={false}
        selected={null}
        onSelect={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Load more departments' }))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })
})
