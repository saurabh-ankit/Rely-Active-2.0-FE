import type { KeyboardEvent } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { DepartmentAnalytics } from '@/lib/types/pettyCash'
import { cn } from '@/lib/utils'
import { formatCurrencyINR } from '../../constants'
import { COLOR } from './analyticsConstants'
import { barWidth, bulletScale, isDeficit, spentLabel } from './analyticsView'

interface BulletRowsProps {
  departments: DepartmentAnalytics[]
  selected: string | null
  onSelect: (key: string) => void
}

const inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const signedINR = (value: number) => `${value < 0 ? '-' : ''}₹${inr0.format(Math.abs(Math.round(value)))}`

/** The pill beside the net: how much is spent, "Overspent" when it is more than there was, "No funds" when there was none. */
const SpentPill = ({ department }: { department: DepartmentAnalytics }) => {
  const label = spentLabel(department)
  if (label === 'No funds') {
    return (
      <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-rose-500">
        No funds
      </span>
    )
  }
  if (isDeficit(department)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-rose-500">
        <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500 motion-reduce:animate-none" />
        {label} Overspent
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-emerald-600 tabular-nums">
      {label}
    </span>
  )
}

/** What the row's tooltip shows: the figures behind the bar. */
const Details = ({ department }: { department: DepartmentAnalytics }) => (
  <div className="w-60 space-y-2 text-xs tabular-nums">
    <div className="flex items-center justify-between gap-2 border-b border-slate-700/70 pb-2">
      <span className="text-sm font-semibold text-white">{department.label}</span>
      <span
        className={cn(
          'rounded px-1.5 py-0.5 text-[10px] font-semibold',
          isDeficit(department) ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300',
        )}
      >
        {spentLabel(department)}
      </span>
    </div>
    <div className="flex justify-between">
      <span className="flex items-center gap-1.5 text-slate-400">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLOR.added }} />
        Budget added
      </span>
      <span className="font-medium text-emerald-300">{formatCurrencyINR(department.added)}</span>
    </div>
    <div className="flex justify-between">
      <span className="flex items-center gap-1.5 text-slate-400">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLOR.residentAdded }} />
        Added by resident
      </span>
      <span className="font-medium text-indigo-300">{formatCurrencyINR(department.residentAdded)}</span>
    </div>
    <div className="flex justify-between">
      <span className="flex items-center gap-1.5 text-slate-400">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLOR.expense }} />
        Expense
      </span>
      <span className="font-medium text-rose-300">{formatCurrencyINR(department.expense)}</span>
    </div>
    {department.expenseSplit.vendor > 0 && (
      <div className="flex justify-between pl-3.5 text-[11px] text-slate-400">
        <span>incl. vendor payments</span>
        <span>{formatCurrencyINR(department.expenseSplit.vendor)}</span>
      </div>
    )}
    <div className="mt-1 flex justify-between border-t border-slate-700/70 pt-2 text-sm font-semibold">
      <span className="text-slate-300">Net balance</span>
      <span className={isDeficit(department) ? 'text-rose-400' : 'text-emerald-400'}>
        {formatCurrencyINR(department.net)}
      </span>
    </div>
  </div>
)

/**
 * One row per department. The track is what the department had (budget added, then what residents paid);
 * the rose bar inside it is what it spent, so overspending reads as a rose bar outrunning the track.
 */
const BulletRows = ({ departments, selected, onSelect }: BulletRowsProps) => {
  const max = bulletScale(departments)
  const ranked = [...departments].sort(
    (a, b) => b.added + b.residentAdded + b.expense - (a.added + a.residentAdded + a.expense),
  )

  const onKey = (event: KeyboardEvent, key: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(key)
    }
  }

  return (
    <ul className="space-y-2.5">
      {ranked.map((department) => {
        const active = selected === department.key
        const dimmed = selected !== null && !active
        const deficit = isDeficit(department)
        const expenseWidth = barWidth(department.expense, max, 1.2)
        return (
          <li key={department.key}>
            <Tooltip>
              <TooltipTrigger
                render={
                  <div
                    role="button"
                    tabIndex={0}
                    aria-pressed={active}
                    aria-label={`${department.label}: net ${formatCurrencyINR(department.net)}, ${spentLabel(department)} spent`}
                    onClick={() => onSelect(department.key)}
                    onKeyDown={(event) => onKey(event, department.key)}
                    className={cn(
                      'grid cursor-pointer grid-cols-1 items-center gap-2 rounded-xl border px-3 py-2.5 outline-none transition-all focus-visible:ring-2 focus-visible:ring-indigo-400 sm:grid-cols-12 sm:gap-3',
                      active
                        ? 'border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600'
                        : deficit
                          ? 'border-rose-100 bg-rose-50/25 hover:border-rose-300 hover:bg-rose-50/50'
                          : 'border-transparent bg-white hover:border-slate-200 hover:bg-slate-50/80',
                      dimmed && 'opacity-40',
                    )}
                  />
                }
              >
                <span className="flex min-w-0 items-center gap-2 sm:col-span-3">
                  <span
                    aria-hidden
                    className={cn('h-2 w-2 shrink-0 rounded-full', deficit ? 'bg-rose-500' : 'bg-emerald-500')}
                  />
                  <span className="text-[13px] leading-tight font-semibold text-slate-800">{department.label}</span>
                </span>

                <span className="relative flex h-5 items-center sm:col-span-6" aria-hidden>
                  <span className="flex h-4 w-full items-center overflow-hidden rounded-md bg-slate-100">
                    {department.added > 0 && (
                      <span
                        className="h-full border-r border-emerald-500/40 bg-emerald-500/25 transition-all duration-500"
                        style={{ width: `${barWidth(department.added, max)}%` }}
                      />
                    )}
                    {department.residentAdded > 0 && (
                      <span
                        className="h-full bg-indigo-600/30 transition-all duration-500"
                        style={{ width: `${barWidth(department.residentAdded, max)}%` }}
                      />
                    )}
                  </span>
                  {expenseWidth > 0 && (
                    <span
                      className={cn(
                        'absolute left-0 h-2 rounded-r-full bg-rose-500 shadow-sm transition-all duration-500',
                        deficit && 'ring-2 ring-rose-200',
                      )}
                      style={{ width: `${expenseWidth}%` }}
                    />
                  )}
                </span>

                <span className="flex items-center justify-between gap-2 tabular-nums sm:col-span-3 sm:justify-end">
                  <span className={cn('text-xs font-bold', deficit ? 'text-rose-500' : 'text-slate-900')}>
                    {signedINR(department.net)}
                  </span>
                  <SpentPill department={department} />
                </span>
              </TooltipTrigger>
              <TooltipContent
                side="top"
                className="max-w-none flex-col items-stretch rounded-xl border border-slate-700/80 bg-[#0F172A] p-3.5 text-white shadow-2xl"
              >
                <Details department={department} />
              </TooltipContent>
            </Tooltip>
          </li>
        )
      })}
    </ul>
  )
}

export default BulletRows
