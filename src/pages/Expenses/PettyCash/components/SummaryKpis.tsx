import { ArrowDownLeft, ArrowUpRight, ReceiptText, Wallet, type LucideIcon } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import type { PettyCashSummary } from '@/lib/types/pettyCash'
import { cn } from '@/lib/utils'
import { formatCurrencyINR } from '../constants'

interface SummaryKpisProps {
  summary: PettyCashSummary | undefined
  isLoading: boolean
}

interface KpiProps {
  label: string
  value: string
  hint?: string
  icon: LucideIcon
  /** Border + background of the tile. */
  tile: string
  chip: string
  valueTone: string
  labelTone: string
  hintTone: string
  isLoading: boolean
}

const Kpi = ({ label, value, hint, icon: Icon, tile, chip, valueTone, labelTone, hintTone, isLoading }: KpiProps) => (
  <div className={cn('flex min-w-0 items-start justify-between gap-3 rounded-2xl border p-4 shadow-2xs', tile)}>
    <div className="min-w-0">
      <p className={cn('text-[11px] font-semibold uppercase tracking-wider', labelTone)}>{label}</p>
      {isLoading ? (
        <Skeleton className="mt-2 h-8 w-28" />
      ) : (
        <p className={cn('mt-1.5 truncate text-2xl font-bold tracking-tight', valueTone)}>{value}</p>
      )}
      {hint && !isLoading && <p className={cn('mt-1 text-xs', hintTone)}>{hint}</p>}
    </div>
    <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', chip)}>
      <Icon className="h-5 w-5" />
    </span>
  </div>
)

/** The four totals across the top of the page. */
const SummaryKpis = ({ summary, isLoading }: SummaryKpisProps) => {
  const added = summary?.totalAddedEntries ?? 0
  const deducted = summary?.totalDeductedEntries ?? 0
  return (
    <section aria-label="Petty cash totals" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi
        label="Total entries"
        value={String(summary?.totalEntries ?? 0)}
        hint={`${added} Added · ${deducted} Deducted`}
        icon={ReceiptText}
        tile="border-slate-200 bg-white"
        chip="bg-indigo-50 text-indigo-600"
        valueTone="text-slate-900"
        labelTone="text-slate-500"
        hintTone="text-slate-500"
        isLoading={isLoading}
      />
      <Kpi
        label="Total added"
        value={formatCurrencyINR(summary?.totalAdded)}
        hint="Money added to petty cash"
        icon={ArrowDownLeft}
        tile="border-slate-200 bg-white"
        chip="bg-emerald-50 text-emerald-600"
        valueTone="text-emerald-600"
        labelTone="text-slate-500"
        hintTone="text-slate-500"
        isLoading={isLoading}
      />
      <Kpi
        label="Total deducted"
        value={formatCurrencyINR(summary?.totalDeducted)}
        hint="Spent from petty cash"
        icon={ArrowUpRight}
        tile="border-rose-200 bg-white"
        chip="bg-rose-50 text-rose-600"
        valueTone="text-rose-600"
        labelTone="text-slate-500"
        hintTone="text-slate-500"
        isLoading={isLoading}
      />
      <Kpi
        label="Net balance"
        value={formatCurrencyINR(summary?.balance)}
        hint="Available petty cash"
        icon={Wallet}
        tile="border-[#1e2a4a] bg-[#1e2a4a]"
        chip="bg-white/15 text-white"
        valueTone="text-white"
        labelTone="text-slate-300"
        hintTone="text-slate-300"
        isLoading={isLoading}
      />
    </section>
  )
}

export default SummaryKpis
