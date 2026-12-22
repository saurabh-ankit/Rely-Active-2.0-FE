import { ArrowDownLeft, ArrowUpRight, Scale, Users, type LucideIcon } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import type { AnalyticsTotals } from '@/lib/types/pettyCash'
import { cn } from '@/lib/utils'
import { formatCurrencyINR } from '../../constants'
import { COLOR } from './analyticsConstants'
import { fundsOf } from './analyticsView'

interface TileProps {
  label: string
  value: string
  icon: LucideIcon
  tile: string
  chip: string
  valueColor: string
  labelTone: string
  isLoading: boolean
  children: React.ReactNode
}

const Tile = ({ label, value, icon: Icon, tile, chip, valueColor, labelTone, isLoading, children }: TileProps) => (
  <div
    className={cn(
      'flex min-w-0 flex-col justify-between rounded-2xl border p-5 shadow-sm transition-shadow hover:shadow-md',
      tile,
    )}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className={cn('text-[11px] font-bold uppercase tracking-wider', labelTone)}>{label}</p>
        {isLoading ? (
          <Skeleton className="mt-2 h-8 w-32" />
        ) : (
          <p className="mt-1.5 truncate text-2xl font-bold tracking-tight tabular-nums" style={{ color: valueColor }}>
            {value}
          </p>
        )}
      </div>
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', chip)}>
        <Icon className="h-5 w-5" />
      </span>
    </div>
    {!isLoading && <div className="mt-3">{children}</div>}
  </div>
)

const Hint = ({ children, tone = 'text-slate-500' }: { children: React.ReactNode; tone?: string }) => (
  <p className={cn('text-xs', tone)}>{children}</p>
)

/** The four totals across the top; they follow the highlighted department. */
const AnalyticsKpis = ({ totals, isLoading }: { totals: AnalyticsTotals | undefined; isLoading: boolean }) => {
  const funds = totals ? fundsOf(totals) : 0
  const spent = totals && funds > 0 ? `${((totals.expense / funds) * 100).toFixed(1)}% of total funds` : null

  return (
    <section aria-label="Analytics totals" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile
        label="Budget added"
        value={formatCurrencyINR(totals?.added)}
        icon={ArrowDownLeft}
        tile="border-slate-200/80 bg-white"
        chip="bg-emerald-50 text-emerald-500"
        valueColor={COLOR.added}
        labelTone="text-slate-500"
        isLoading={isLoading}
      >
        <Hint>Added to department petty cash</Hint>
      </Tile>
      <Tile
        label="Expense"
        value={formatCurrencyINR(totals?.expense)}
        icon={ArrowUpRight}
        tile="border-rose-200/80 bg-white"
        chip="bg-rose-50 text-rose-500"
        valueColor={COLOR.expense}
        labelTone="text-slate-500"
        isLoading={isLoading}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Hint>Petty cash and vendor payments</Hint>
          {spent && (
            <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-500 tabular-nums">
              {spent}
            </span>
          )}
        </div>
      </Tile>
      <Tile
        label="Added by resident"
        value={formatCurrencyINR(totals?.residentAdded)}
        icon={Users}
        tile="border-indigo-200/80 bg-white"
        chip="bg-indigo-50 text-indigo-600"
        valueColor={COLOR.residentAdded}
        labelTone="text-slate-500"
        isLoading={isLoading}
      >
        <Hint>Paid by residents through billing</Hint>
      </Tile>
      <Tile
        label="Net position"
        value={formatCurrencyINR(totals?.net)}
        icon={Scale}
        tile="border-slate-800 bg-[#0F172A] text-white shadow-md"
        chip="bg-white/10 text-emerald-400"
        valueColor="#ffffff"
        labelTone="text-slate-400"
        isLoading={isLoading}
      >
        <Hint tone="text-slate-400">Added + resident − expense</Hint>
      </Tile>
    </section>
  )
}

export default AnalyticsKpis
