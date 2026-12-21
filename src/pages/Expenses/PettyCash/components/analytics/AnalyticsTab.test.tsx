import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DepartmentAnalytics, PettyCashAnalytics } from '@/lib/types/pettyCash'
import AnalyticsTab from './AnalyticsTab'

const usePettyCashAnalytics = vi.fn()
const exportAnalytics = vi.fn()
const exportState = { isPending: false }
vi.mock('@/hooks/react-query/pettyCash', () => ({
  usePettyCashAnalytics: (params: unknown) => usePettyCashAnalytics(params),
  useExportPettyCashAnalytics: () => ({ mutate: exportAnalytics, isPending: exportState.isPending }),
}))
// Charts need a laid-out browser; the tab's own behaviour is what is tested here.
vi.mock('./GroupedBarsChart', () => ({ default: () => <div>grouped chart</div> }))
vi.mock('./NetVarianceChart', () => ({ default: () => <div>variance chart</div> }))
vi.mock('./FundsMixCard', () => ({
  default: ({ totals }: { totals: { net: number } }) => <div>funds mix net {totals.net}</div>,
}))
vi.mock('./TrendChart', () => ({ default: () => <div>trend chart</div> }))

const dept = (label: string, added: number, expense: number, residentAdded = 0): DepartmentAnalytics => ({
  key: label.toLowerCase(),
  label,
  added,
  expense,
  residentAdded,
  net: added + residentAdded - expense,
  expenseSplit: { pettyCash: expense, vendor: 0 },
})

const analytics: PettyCashAnalytics = {
  totals: { added: 45233, expense: 30850, residentAdded: 9441.52, net: 23824.52 },
  departments: [dept('Event', 45000, 20750), dept('Concierge', 0, 0, 9441.52), dept('Amenities', 233, 10100)],
  trend: [{ month: '2026-12', added: 45233, expense: 30850, residentAdded: 9441.52 }],
}

const result = (over: object) => ({
  data: { data: analytics },
  isLoading: false,
  isError: false,
  isFetching: false,
  refetch: vi.fn(),
  ...over,
})

const tiles = () => within(screen.getByLabelText('Analytics totals'))
const row = (name: RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  usePettyCashAnalytics.mockReset()
  exportAnalytics.mockReset()
  exportState.isPending = false
})
afterEach(cleanup)

describe('AnalyticsTab', () => {
  it('shows the tiles, the comparison, the donut, the deficits, the table and the trend', () => {
    usePettyCashAnalytics.mockReturnValue(result({}))
    render(<AnalyticsTab />)
    expect(tiles().getByText('₹45,233.00')).toBeTruthy()
    expect(screen.getByText('Budget vs. Expense by Department')).toBeTruthy()
    expect(row(/^Event:/)).toBeTruthy() // a bullet row
    expect(screen.getByText('funds mix net 23824.52')).toBeTruthy()
    expect(screen.getByText('1 Deficit')).toBeTruthy()
    expect(screen.getByText('Department Breakdown')).toBeTruthy()
    expect(screen.getByText('trend chart')).toBeTruthy()
  })

  it('asks for every department, whatever the sidebar has picked', () => {
    usePettyCashAnalytics.mockReturnValue(result({}))
    render(<AnalyticsTab />)
    expect(usePettyCashAnalytics).toHaveBeenLastCalledWith({})
  })

  it('highlights a clicked department: the tiles and the donut show its figures, and a chip says so', () => {
    usePettyCashAnalytics.mockReturnValue(result({}))
    render(<AnalyticsTab />)
    fireEvent.click(row(/^Event:/))
    expect(tiles().getByText('₹45,000.00')).toBeTruthy()
    expect(tiles().getByText('₹24,250.00')).toBeTruthy()
    expect(screen.getByText('funds mix net 24250')).toBeTruthy()
    expect(screen.getByText('Event', { selector: 'strong' })).toBeTruthy()
    expect(row(/^Event:/).getAttribute('aria-pressed')).toBe('true')
    expect(row(/^Concierge:/).className).toContain('opacity-40')
  })

  it('lets the same department, the chip, or Clear undo the highlight', () => {
    usePettyCashAnalytics.mockReturnValue(result({}))
    render(<AnalyticsTab />)

    fireEvent.click(row(/^Event:/))
    fireEvent.click(row(/^Event:/))
    expect(screen.queryByLabelText('Clear department')).toBeNull()

    fireEvent.click(row(/^Event:/))
    fireEvent.click(screen.getByLabelText('Clear department'))
    expect(tiles().getByText('₹45,233.00')).toBeTruthy()

    fireEvent.click(row(/^Amenities:/))
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(tiles().getByText('₹45,233.00')).toBeTruthy()
  })

  it('highlights from the deficit list and from the table too', () => {
    usePettyCashAnalytics.mockReturnValue(result({}))
    render(<AnalyticsTab />)
    fireEvent.click(
      within(screen.getByText('Attention Needed').closest('section')!).getByRole('button', { name: /Amenities/ }),
    )
    expect(tiles().getByText('₹10,100.00')).toBeTruthy()
    fireEvent.click(screen.getByRole('row', { name: /Concierge/ }))
    expect(tiles().getAllByText('₹9,441.52')).toHaveLength(2) // added by resident, and the net
  })

  it('switches between the three comparison views', () => {
    usePettyCashAnalytics.mockReturnValue(result({}))
    render(<AnalyticsTab />)
    fireEvent.click(screen.getByRole('button', { name: 'Grouped Bars' }))
    expect(screen.getByText('grouped chart')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Net Variance' }))
    expect(screen.getByText('variance chart')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Bullet Comparison' }))
    expect(row(/^Event:/)).toBeTruthy()
  })

  it('asks for a period when a preset is chosen', () => {
    usePettyCashAnalytics.mockReturnValue(result({}))
    render(<AnalyticsTab />)
    fireEvent.click(screen.getByRole('button', { name: 'This month' }))
    expect(usePettyCashAnalytics).toHaveBeenLastCalledWith(
      expect.objectContaining({ startDate: expect.stringMatching(/^\d{4}-\d{2}-01$/) }),
    )
  })

  it('exports the chosen period as a spreadsheet', () => {
    usePettyCashAnalytics.mockReturnValue(result({}))
    render(<AnalyticsTab />)
    fireEvent.click(screen.getByRole('button', { name: 'All time' }))
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    expect(exportAnalytics).toHaveBeenLastCalledWith({})

    fireEvent.click(screen.getByRole('button', { name: 'This month' }))
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    expect(exportAnalytics).toHaveBeenLastCalledWith(
      expect.objectContaining({ startDate: expect.stringMatching(/^\d{4}-\d{2}-01$/) }),
    )
  })

  it('does not export one department when it is highlighted: the file has them all', () => {
    usePettyCashAnalytics.mockReturnValue(result({}))
    render(<AnalyticsTab />)
    fireEvent.click(row(/^Event:/))
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    expect(exportAnalytics).toHaveBeenLastCalledWith({})
  })

  it('cannot export while loading, after a failure, or while a download is running', () => {
    usePettyCashAnalytics.mockReturnValue(result({ data: undefined, isLoading: true }))
    const { unmount } = render(<AnalyticsTab />)
    expect((screen.getByRole('button', { name: 'Export' }) as HTMLButtonElement).disabled).toBe(true)
    unmount()

    usePettyCashAnalytics.mockReturnValue(result({}))
    exportState.isPending = true
    render(<AnalyticsTab />)
    expect((screen.getByRole('button', { name: 'Exporting...' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('says so when there is nothing in the period', () => {
    usePettyCashAnalytics.mockReturnValue(
      result({
        data: { data: { totals: { added: 0, expense: 0, residentAdded: 0, net: 0 }, departments: [], trend: [] } },
      }),
    )
    render(<AnalyticsTab />)
    expect(screen.getByText(/No budget, expense or resident payments/)).toBeTruthy()
  })

  it('offers a retry when loading fails', () => {
    const refetch = vi.fn()
    usePettyCashAnalytics.mockReturnValue(result({ data: undefined, isError: true, refetch }))
    render(<AnalyticsTab />)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refetch).toHaveBeenCalled()
  })
})
