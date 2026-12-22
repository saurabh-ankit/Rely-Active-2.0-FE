import type { DepartmentAnalytics } from '@/lib/types/pettyCash'
import { cn } from '@/lib/utils'
import { formatCurrencyINR } from '../../constants'
import { deficitReason } from './analyticsView'

interface AttentionCardProps {
  /** The departments in deficit, the deepest first. */
  deficits: DepartmentAnalytics[]
  selected: string | null
  onSelect: (key: string) => void
}

/** "Attention Needed": the departments that spent more than they had, each a shortcut to highlight it. */
const AttentionCard = ({ deficits, selected, onSelect }: AttentionCardProps) => (
  <section
    className={cn(
      'flex flex-1 flex-col rounded-2xl border bg-white p-5 shadow-sm',
      deficits.length > 0 ? 'border-rose-200/80' : 'border-emerald-200/80',
    )}
  >
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span
          aria-hidden
          className={cn(
            'h-2.5 w-2.5 rounded-full motion-reduce:animate-none',
            deficits.length > 0 ? 'animate-pulse bg-rose-500' : 'bg-emerald-500',
          )}
        />
        <h3 className="text-base font-bold text-slate-900">Attention Needed</h3>
      </div>
      {deficits.length > 0 && (
        <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-500">
          {deficits.length} {deficits.length === 1 ? 'Deficit' : 'Deficits'}
        </span>
      )}
    </div>

    {deficits.length === 0 ? (
      <p className="text-xs text-slate-500">No department has spent more than it was given.</p>
    ) : (
      <>
        <p className="mb-3.5 text-xs text-slate-500">
          Departments currently operating in negative net position. Click to inspect.
        </p>
        <ul className="flex-1 space-y-2.5">
          {deficits.map((department) => (
            <li key={department.key}>
              <button
                type="button"
                aria-pressed={selected === department.key}
                onClick={() => onSelect(department.key)}
                className={cn(
                  'flex w-full items-start justify-between gap-2 rounded-xl border p-3 text-left transition-all',
                  selected === department.key
                    ? 'border-rose-500 bg-rose-100/70 ring-1 ring-rose-500'
                    : 'border-rose-200/70 bg-rose-50/50 hover:border-rose-300 hover:bg-rose-50',
                )}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{department.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-slate-600">
                    {deficitReason(department)}
                  </span>
                </span>
                <span className="text-sm font-bold whitespace-nowrap text-rose-500 tabular-nums">
                  {formatCurrencyINR(department.net)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </>
    )}
  </section>
)

export default AttentionCard
