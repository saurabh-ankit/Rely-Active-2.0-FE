import { useMemo, useState, type KeyboardEvent } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { AnalyticsTotals, DepartmentAnalytics } from '@/lib/types/pettyCash'
import { cn } from '@/lib/utils'
import { formatCurrencyINR } from '../../constants'
import {
  filterDepartments,
  fundsOf,
  isDeficit,
  sortDepartments,
  spentLabel,
  spentPercent,
  type SortColumn,
  type SortDirection,
  type TableFilter,
} from './analyticsView'

interface DepartmentBreakdownTableProps {
  departments: DepartmentAnalytics[]
  /** The totals of every department, for the footer. */
  totals: AnalyticsTotals
  /** The highlighted department key, if any. */
  selected: string | null
  onSelect: (key: string) => void
}

const COLUMNS: { key: SortColumn; label: string; numeric: boolean }[] = [
  { key: 'label', label: 'Department', numeric: false },
  { key: 'added', label: 'Budget added', numeric: true },
  { key: 'expense', label: 'Expense', numeric: true },
  { key: 'residentAdded', label: 'Added by resident', numeric: true },
  { key: 'net', label: 'Net', numeric: true },
  { key: 'spent', label: 'Funds spent', numeric: false },
]

const SpentCell = ({ department }: { department: DepartmentAnalytics }) => {
  const label = spentLabel(department)
  if (label === 'No funds') {
    return (
      <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-500">
        No funds
      </span>
    )
  }
  const percent = spentPercent(department) ?? 0
  const deficit = isDeficit(department)
  return (
    <div className="flex items-center gap-2.5">
      <div
        role="progressbar"
        aria-label="Share of funds spent"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, percent)}
        className="h-2 max-w-[110px] flex-1 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={cn('h-full rounded-full', deficit ? 'bg-rose-500' : 'bg-emerald-500')}
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
      <span
        className={cn(
          'text-xs tabular-nums',
          deficit ? 'font-bold text-rose-500' : percent === 0 ? 'text-slate-400' : 'font-semibold text-slate-600',
        )}
      >
        {label}
      </span>
    </div>
  )
}

/** "Department Breakdown": every department with the three measures; filter, search, sort, click to highlight. */
const DepartmentBreakdownTable = ({ departments, totals, selected, onSelect }: DepartmentBreakdownTableProps) => {
  const [filter, setFilter] = useState<TableFilter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ column: SortColumn | null; direction: SortDirection }>({
    column: null,
    direction: 'asc',
  })

  const overspent = useMemo(() => departments.filter(isDeficit).length, [departments])
  const rows = useMemo(
    () => sortDepartments(filterDepartments(departments, filter, query), sort.column, sort.direction),
    [departments, filter, query, sort],
  )

  const toggleSort = (column: SortColumn) =>
    setSort((current) =>
      current.column === column
        ? { column, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { column, direction: 'asc' },
    )

  const onKey = (event: KeyboardEvent, key: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(key)
    }
  }

  const filters: { key: TableFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: departments.length },
    { key: 'deficit', label: 'Overspent / Deficit', count: overspent },
    { key: 'healthy', label: 'Healthy', count: departments.length - overspent },
  ]
  const totalFunds = fundsOf(totals)
  const overall = totalFunds > 0 ? `${((totals.expense / totalFunds) * 100).toFixed(1)}% overall spent` : ''

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900">Department Breakdown</h3>
          <p className="mt-0.5 text-xs text-slate-500">Click column headers to sort or use the quick filters.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Show"
            className="inline-flex rounded-xl border border-slate-200/60 bg-slate-100 p-1 text-xs"
          >
            {filters.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={filter === item.key}
                onClick={() => setFilter(item.key)}
                className={cn(
                  'rounded-lg px-3 py-1 transition',
                  filter === item.key
                    ? 'bg-white font-semibold text-slate-900 shadow-sm'
                    : 'font-medium text-slate-600 hover:text-slate-900',
                )}
              >
                {item.label} ({item.count})
              </button>
            ))}
          </div>
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search department..."
              aria-label="Search department"
              className="w-48 rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs transition focus:border-indigo-600 focus:bg-white focus:ring-2 focus:ring-indigo-600/20 focus:outline-none sm:w-56"
            />
          </div>
        </div>
      </div>

      <Table>
        <TableHeader className="bg-slate-50/70">
          <TableRow>
            {COLUMNS.map((column) => {
              const active = sort.column === column.key
              const Icon = !active ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown
              return (
                <TableHead
                  key={column.key}
                  aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                  className={cn(
                    'px-4 text-[11px] font-bold tracking-wider text-slate-500 uppercase',
                    column.numeric && 'text-right',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(column.key)}
                    className={cn(
                      'inline-flex items-center gap-1 whitespace-nowrap transition hover:text-slate-800',
                      active && 'text-indigo-600',
                    )}
                  >
                    {column.label}
                    <Icon aria-hidden className={cn('h-3 w-3', !active && 'text-slate-300')} />
                  </button>
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={COLUMNS.length} className="py-10 text-center text-sm text-slate-500">
                No departments match the current filter.
              </TableCell>
            </TableRow>
          ) : (
            rows.map((department) => {
              const deficit = isDeficit(department)
              const active = selected === department.key
              return (
                <TableRow
                  key={department.key}
                  tabIndex={0}
                  aria-label={`${department.label}: highlight this department`}
                  aria-selected={active}
                  onClick={() => onSelect(department.key)}
                  onKeyDown={(event) => onKey(event, department.key)}
                  className={cn(
                    'cursor-pointer',
                    active ? 'bg-indigo-50/60' : deficit ? 'bg-rose-50/20 hover:bg-rose-50/50' : 'hover:bg-slate-50/80',
                  )}
                >
                  <TableCell className="px-4 font-semibold whitespace-nowrap text-slate-900">
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className={cn('h-2 w-2 rounded-full', deficit ? 'bg-rose-500' : 'bg-emerald-500')}
                      />
                      {department.label}
                    </span>
                  </TableCell>
                  <TableCell className="px-4 text-right font-medium whitespace-nowrap text-emerald-500 tabular-nums">
                    {formatCurrencyINR(department.added)}
                  </TableCell>
                  <TableCell className="px-4 text-right whitespace-nowrap tabular-nums">
                    <span className="font-medium text-rose-500">{formatCurrencyINR(department.expense)}</span>
                    {department.expenseSplit.vendor > 0 && (
                      <span className="block text-[11px] text-slate-400">
                        incl. {formatCurrencyINR(department.expenseSplit.vendor)} vendor
                      </span>
                    )}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'px-4 text-right font-medium whitespace-nowrap tabular-nums',
                      department.residentAdded > 0 ? 'text-indigo-600' : 'text-slate-400',
                    )}
                  >
                    {formatCurrencyINR(department.residentAdded)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'px-4 text-right font-bold whitespace-nowrap tabular-nums',
                      deficit ? 'text-rose-500' : 'text-slate-900',
                    )}
                  >
                    {formatCurrencyINR(department.net)}
                  </TableCell>
                  <TableCell className="px-4 whitespace-nowrap">
                    <SpentCell department={department} />
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
        <TableFooter className="bg-slate-50/90">
          <TableRow className="font-bold tabular-nums">
            <TableCell className="px-4 text-slate-900">All departments</TableCell>
            <TableCell className="px-4 text-right text-emerald-500">{formatCurrencyINR(totals.added)}</TableCell>
            <TableCell className="px-4 text-right text-rose-500">{formatCurrencyINR(totals.expense)}</TableCell>
            <TableCell className="px-4 text-right text-indigo-600">{formatCurrencyINR(totals.residentAdded)}</TableCell>
            <TableCell className="px-4 text-right text-[#0F172A]">{formatCurrencyINR(totals.net)}</TableCell>
            <TableCell className="px-4 text-xs font-semibold text-slate-500">{overall}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </section>
  )
}

export default DepartmentBreakdownTable
