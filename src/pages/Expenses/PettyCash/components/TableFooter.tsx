import { cn } from '@/lib/utils'
import { formatCurrencyINR } from '../constants'

interface TableFooterProps {
  shown: number
  total: number
  /** What the visible rows add up to (negative when more went out than came in). */
  netSum: number
  label?: string
}

/** "Showing 5 of 8 entries" and the sum of the rows on screen, under a table. */
const TableFooter = ({ shown, total, netSum, label = 'Net Sum (visible rows)' }: TableFooterProps) => (
  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
    <span className="text-slate-500">
      Showing {shown} of {total} {total === 1 ? 'entry' : 'entries'}
    </span>
    <span className="font-medium text-slate-700">
      {label}:{' '}
      <span className={cn('font-bold', netSum < 0 ? 'text-rose-700' : 'text-slate-900')}>
        {netSum < 0 ? '−' : ''}
        {formatCurrencyINR(Math.abs(netSum))}
      </span>
    </span>
  </div>
)

export default TableFooter
