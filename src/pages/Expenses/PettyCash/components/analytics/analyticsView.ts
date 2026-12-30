import type { AnalyticsTotals, DepartmentAnalytics, PettyCashAnalytics } from '@/lib/types/pettyCash'
import { formatINR } from '@/pages/Dashboard/components/chartUtils'

type Money = Pick<DepartmentAnalytics, 'added' | 'expense' | 'residentAdded'>

/** Money a department has to spend: what was added to its budget and what residents paid for its services. */
export const fundsOf = (item: Pick<Money, 'added' | 'residentAdded'>): number => item.added + item.residentAdded

/** Whole percent, except below 1%: there it keeps one decimal (0.5, at least 0.1), so money spent never reads as 0%. */
export const percentOf = (part: number, whole: number): number => {
  const percent = (part / whole) * 100
  return percent > 0 && percent < 1 ? Math.max(0.1, Math.round(percent * 10) / 10) : Math.round(percent)
}

/** Share of the funds already spent, in percent; null when there are no funds. */
export const spentPercent = (item: Money): number | null => {
  const funds = fundsOf(item)
  return funds > 0 ? percentOf(item.expense, funds) : null
}

/** ₹1.58L / ₹2.40Cr for big figures (two decimals, as the donut shows them), ₹24,250 below a lakh; the sign leads. */
export function formatLakh(value: number): string {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`
  return `${sign}${formatINR(abs)}`
}

/** Spent more than it was given. */
export const isDeficit = (item: Pick<DepartmentAnalytics, 'net'>): boolean => item.net < 0

/** "46%", "4335%", "No funds" (spent with nothing to spend), or "—" (nothing at all). */
export const spentLabel = (item: Money): string => {
  const percent = spentPercent(item)
  if (percent !== null) return `${percent}%`
  return item.expense > 0 ? 'No funds' : '—'
}

/** The bar width, in percent of the longest bar; never invisible when there is something to show. */
export const barWidth = (value: number, max: number, min = 0): number =>
  value > 0 && max > 0 ? Math.max(min, Math.min(100, (value / max) * 100)) : 0

/** The value the longest bullet bar stands for. */
export const bulletScale = (departments: DepartmentAnalytics[]): number =>
  Math.max(1, ...departments.map((d) => Math.max(fundsOf(d), d.expense)))

/** The departments that spent more than they had, the biggest hole first. */
export const deficits = (departments: DepartmentAnalytics[]): DepartmentAnalytics[] =>
  departments.filter(isDeficit).sort((a, b) => a.net - b.net)

export const deficitReason = (item: DepartmentAnalytics): string => {
  const percent = spentPercent(item)
  return percent === null
    ? 'No funds allocated'
    : `${percent}% spent — ${formatINR(fundsOf(item))} funds vs ${formatINR(item.expense)} expense`
}

export interface MixSlice {
  key: 'added' | 'residentAdded' | 'expense'
  label: string
  value: number
  /** Share of everything that came in or went out, in percent with one decimal. */
  share: number
}

/** The three measures as shares of their sum (the donut). */
export function fundsMix(totals: AnalyticsTotals): MixSlice[] {
  const sum = totals.added + totals.residentAdded + totals.expense
  const slice = (key: MixSlice['key'], label: string, value: number): MixSlice => ({
    key,
    label,
    value,
    share: sum > 0 ? Math.round((value / sum) * 1000) / 10 : 0,
  })
  return [
    slice('added', 'Budget added', totals.added),
    slice('residentAdded', 'Added by resident', totals.residentAdded),
    slice('expense', 'Expense (outflow)', totals.expense),
  ]
}

/** The totals of the highlighted department, or of everything. */
export function totalsFor(analytics: PettyCashAnalytics, selectedKey: string | null): AnalyticsTotals {
  const found = selectedKey ? analytics.departments.find((d) => d.key === selectedKey) : undefined
  return found
    ? { added: found.added, expense: found.expense, residentAdded: found.residentAdded, net: found.net }
    : analytics.totals
}

export type SortColumn = 'label' | 'added' | 'expense' | 'residentAdded' | 'net' | 'spent'
export type SortDirection = 'asc' | 'desc'
export type TableFilter = 'all' | 'deficit' | 'healthy'

/** Sorted by a column; with no column the rows stay in the order the server gave. "No funds" counts as the most spent. */
export function sortDepartments(
  rows: DepartmentAnalytics[],
  column: SortColumn | null,
  direction: SortDirection,
): DepartmentAnalytics[] {
  if (!column) return rows
  const sign = direction === 'asc' ? 1 : -1
  const value = (row: DepartmentAnalytics): number | string => {
    if (column === 'label') return row.label
    if (column === 'spent') return spentPercent(row) ?? (row.expense > 0 ? Number.MAX_SAFE_INTEGER : -1)
    return row[column]
  }
  return [...rows].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    return sign * (typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y))
  })
}

export function filterDepartments(
  rows: DepartmentAnalytics[],
  filter: TableFilter,
  query: string,
): DepartmentAnalytics[] {
  const needle = query.trim().toLowerCase()
  return rows.filter((row) => {
    if (filter === 'deficit' && !isDeficit(row)) return false
    if (filter === 'healthy' && isDeficit(row)) return false
    return !needle || row.label.toLowerCase().includes(needle)
  })
}
