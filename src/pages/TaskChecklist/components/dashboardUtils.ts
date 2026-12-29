import type { TaskOccurrenceStatus } from '@/lib/types/taskChecklist'

export const PERIODS = [
  { label: 'Today', days: 1 },
  { label: 'This week', days: 7 },
  { label: 'This month', days: 30 },
  { label: 'Quarter', days: 90 },
] as const
export type PeriodDays = (typeof PERIODS)[number]['days']

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** The first day of a window that ends today and covers `days` days. */
export const ymdDaysAgo = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() - days + 1)
  return ymd(d)
}
export const todayYmd = () => ymd(new Date())

export const pct = (n: number) => `${Math.round(n)}%`

export const TH = 'px-4 py-3 text-[11px] font-bold tracking-wider text-slate-500 uppercase'

export const PAGE_SIZES = [10, 20, 50] as const

/** 1 … 4 5 [6] 7 8 … 20: the page numbers to show, with `null` for a gap. */
export function pageWindow(page: number, totalPages: number): Array<number | null> {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1)
  const pages = new Set([1, totalPages, page - 1, page, page + 1])
  if (page <= 3) [2, 3, 4].forEach((p) => pages.add(p))
  if (page >= totalPages - 2) [totalPages - 3, totalPages - 2, totalPages - 1].forEach((p) => pages.add(p))
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b)
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1]! > 1 ? [null, p] : [p]))
}

/** The status tabs above a task list: which statuses each one shows. */
export const STATUS_TABS: ReadonlyArray<{ value: string; label: string; statuses?: TaskOccurrenceStatus[] }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending', statuses: ['PENDING', 'IN_PROGRESS'] },
  { value: 'approval', label: 'Waiting approval', statuses: ['AWAITING_APPROVAL'] },
  { value: 'completed', label: 'Completed', statuses: ['COMPLETED'] },
  { value: 'overdue', label: 'Overdue', statuses: ['OVERDUE'] },
  { value: 'missed', label: 'Missed', statuses: ['MISSED'] },
]
