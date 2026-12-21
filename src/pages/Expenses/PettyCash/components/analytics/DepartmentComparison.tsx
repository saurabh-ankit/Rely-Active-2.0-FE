import { useState } from 'react'
import type { DepartmentAnalytics } from '@/lib/types/pettyCash'
import { cn } from '@/lib/utils'
import BulletRows from './BulletRows'
import GroupedBarsChart from './GroupedBarsChart'
import NetVarianceChart from './NetVarianceChart'
import { MEASURES } from './analyticsConstants'

type Mode = 'bullet' | 'grouped' | 'variance'

const MODES: { key: Mode; label: string }[] = [
  { key: 'bullet', label: 'Bullet Comparison' },
  { key: 'grouped', label: 'Grouped Bars' },
  { key: 'variance', label: 'Net Variance' },
]

interface DepartmentComparisonProps {
  departments: DepartmentAnalytics[]
  selected: string | null
  onSelect: (key: string) => void
}

/** "Budget vs. Expense by Department": the same departments as bullets, grouped columns, or net bars. */
const DepartmentComparison = ({ departments, selected, onSelect }: DepartmentComparisonProps) => {
  const [mode, setMode] = useState<Mode>('bullet')

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-8">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900">Budget vs. Expense by Department</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Click any department to highlight it and see its figures in the tiles above.
          </p>
        </div>
        <div
          role="group"
          aria-label="Chart view"
          className="inline-flex self-start rounded-xl border border-slate-200/60 bg-slate-100 p-1 sm:self-auto"
        >
          {MODES.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={mode === item.key}
              onClick={() => setMode(item.key)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs transition',
                mode === item.key
                  ? 'bg-white font-semibold text-slate-900 shadow-sm'
                  : 'font-medium text-slate-600 hover:text-slate-900',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[11px] text-slate-600">
        <ul className="flex flex-wrap items-center gap-4" aria-label="Legend">
          {mode === 'variance' ? (
            <>
              <li className="inline-flex items-center gap-1.5 font-medium">
                <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: MEASURES[0].color }} />
                Surplus
              </li>
              <li className="inline-flex items-center gap-1.5 font-medium">
                <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: MEASURES[1].color }} />
                Deficit
              </li>
            </>
          ) : (
            MEASURES.map((m) => (
              <li key={m.key} className="inline-flex items-center gap-1.5 font-medium">
                <span
                  aria-hidden
                  className={cn(
                    'rounded-sm',
                    m.key === 'expense' && mode === 'bullet' ? 'h-1.5 w-2.5 rounded-full' : 'h-2.5 w-2.5',
                  )}
                  style={{ backgroundColor: m.color }}
                />
                {m.label}
              </li>
            ))
          )}
        </ul>
        <span className="text-slate-400">Sorted by total funds &amp; activity</span>
      </div>

      <div className="flex-1 p-4 sm:p-5">
        {mode === 'bullet' && <BulletRows departments={departments} selected={selected} onSelect={onSelect} />}
        {mode === 'grouped' && <GroupedBarsChart departments={departments} />}
        {mode === 'variance' && <NetVarianceChart departments={departments} />}
      </div>
    </section>
  )
}

export default DepartmentComparison
