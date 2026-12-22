import { Cell, Pie, PieChart } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import type { AnalyticsTotals } from '@/lib/types/pettyCash'
import { cn } from '@/lib/utils'
import { formatINR } from '@/pages/Dashboard/components/chartUtils'
import { EmptyChart } from '@/pages/Dashboard/components/shared'
import { COLOR } from './analyticsConstants'
import { formatLakh, fundsMix, fundsOf } from './analyticsView'

const config = {
  added: { label: 'Budget added', color: COLOR.added },
  residentAdded: { label: 'Added by resident', color: COLOR.residentAdded },
  expense: { label: 'Expense (outflow)', color: COLOR.expense },
} as ChartConfig

/** "Funds & Cashflow Mix": what came in against what went out, with the net in the middle. */
const FundsMixCard = ({ totals }: { totals: AnalyticsTotals }) => {
  const mix = fundsMix(totals)
  const slices = mix.filter((slice) => slice.value > 0)
  const overdrawn = totals.net < 0

  return (
    <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900">Funds &amp; Cashflow Mix</h3>
          <p className="text-xs text-slate-500">Total inflow vs. outflow</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500 tabular-nums">
          In: {formatLakh(fundsOf(totals))}
        </span>
      </div>

      {slices.length === 0 ? (
        <EmptyChart message="Nothing to show yet" className="h-52" />
      ) : (
        <div className="relative flex h-52 w-full items-center justify-center">
          <ChartContainer config={config} className="aspect-auto h-52 w-full">
            <PieChart>
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    nameKey="key"
                    hideLabel
                    formatter={(value, name) => (
                      <div className="flex w-full items-center justify-between gap-4">
                        <span className="text-muted-foreground">{config[String(name)]?.label ?? name}</span>
                        <span className="font-mono font-medium text-foreground tabular-nums">
                          {formatINR(Number(value))}
                        </span>
                      </div>
                    )}
                  />
                }
                wrapperStyle={{ zIndex: 20 }}
              />
              <Pie
                data={slices}
                dataKey="value"
                nameKey="key"
                innerRadius="72%"
                outerRadius="100%"
                paddingAngle={slices.length > 1 ? 2 : 0}
                stroke={slices.length > 1 ? '#ffffff' : 'none'}
                strokeWidth={3}
              >
                {slices.map((slice) => (
                  <Cell key={slice.key} fill={COLOR[slice.key]} />
                ))}
              </Pie>
            </PieChart>
          </ChartContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Net</span>
            <span className="text-xl font-extrabold tracking-tight text-[#0F172A] tabular-nums">
              {formatLakh(totals.net)}
            </span>
            <span className={cn('text-[10px] font-medium', overdrawn ? 'text-rose-500' : 'text-emerald-600')}>
              {overdrawn ? 'Overdrawn' : 'Available'}
            </span>
          </div>
        </div>
      )}

      <ul className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs tabular-nums">
        {mix.map((slice) => (
          <li key={slice.key} className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-medium text-slate-600">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLOR[slice.key] }} />
              {slice.label}
            </span>
            <span className={cn('font-semibold', slice.key === 'expense' ? 'text-rose-500' : 'text-slate-900')}>
              {formatINR(slice.value)} <span className="ml-1 font-normal text-slate-400">{slice.share}%</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default FundsMixCard
