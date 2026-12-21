import { useMemo, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useExportPettyCashAnalytics, usePettyCashAnalytics } from '@/hooks/react-query/pettyCash'
import { cn } from '@/lib/utils'
import { EmptyChart } from '@/pages/Dashboard/components/shared'
import AnalyticsFilters from './AnalyticsFilters'
import AnalyticsKpis from './AnalyticsKpis'
import AttentionCard from './AttentionCard'
import { deficits, totalsFor } from './analyticsView'
import { presetRange, type DateRange, type RangePreset } from './dateRanges'
import DepartmentBreakdownTable from './DepartmentBreakdownTable'
import DepartmentComparison from './DepartmentComparison'
import FundsMixCard from './FundsMixCard'
import TrendChart from './TrendChart'

/**
 * Department Budget & Expense → Analytics: what each department was given, spent, and was paid by residents.
 * Always shows every department; clicking one highlights it and the tiles and donut switch to its figures.
 */
const AnalyticsTab = () => {
  const [preset, setPreset] = useState<RangePreset>('all')
  const [range, setRange] = useState<DateRange>(() => presetRange('all'))
  const [selected, setSelected] = useState<string | null>(null)
  // Bumped by Clear so the table forgets its own filter, search and sort too.
  const [resetCount, setResetCount] = useState(0)

  const params = useMemo(
    () => ({ ...(range.start && { startDate: range.start }), ...(range.end && { endDate: range.end }) }),
    [range],
  )
  const { data, isLoading, isError, isFetching, refetch } = usePettyCashAnalytics(params)
  const analytics = data?.data
  const exportMutation = useExportPettyCashAnalytics()

  // A department that has no activity in a new period cannot stay highlighted.
  const highlighted = analytics?.departments.find((d) => d.key === selected) ?? null
  const highlightedKey = highlighted?.key ?? null

  const pickPreset = (next: Exclude<RangePreset, 'custom'>) => {
    setPreset(next)
    setRange(presetRange(next))
  }
  const editRange = (change: Partial<DateRange>) => {
    setPreset('custom')
    setRange((current) => ({ ...current, ...change }))
  }
  const toggle = (key: string) => setSelected((current) => (current === key ? null : key))
  const clearAll = () => {
    pickPreset('all')
    setSelected(null)
    setResetCount((count) => count + 1)
  }

  const filters = (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
      <AnalyticsFilters
        preset={preset}
        range={range}
        onPreset={pickPreset}
        onRange={editRange}
        departmentLabel={highlighted?.label ?? null}
        onClearDepartment={() => setSelected(null)}
        canClear={preset !== 'all' || highlightedKey !== null}
        onClear={clearAll}
        onExport={() => exportMutation.mutate(params)}
        isExporting={exportMutation.isPending}
        canExport={!isLoading && !isError}
      />
    </div>
  )

  if (isError && !analytics) {
    return (
      <div className="space-y-4">
        {filters}
        <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            Failed to load analytics.
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void refetch()}
            className="font-semibold underline"
          >
            Retry
          </Button>
        </div>
      </div>
    )
  }

  const scoped = analytics ? totalsFor(analytics, highlightedKey) : undefined

  return (
    <div
      className={cn('space-y-5', isFetching && !isLoading && 'opacity-70 transition-opacity')}
      aria-busy={isFetching}
    >
      {filters}
      <AnalyticsKpis totals={scoped} isLoading={isLoading} />

      {isLoading || !analytics ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-96 rounded-2xl lg:col-span-8" />
          <Skeleton className="h-96 rounded-2xl lg:col-span-4" />
        </div>
      ) : analytics.departments.length === 0 ? (
        <EmptyChart message="No budget, expense or resident payments in this period" className="min-h-56" />
      ) : (
        <>
          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
            <DepartmentComparison departments={analytics.departments} selected={highlightedKey} onSelect={toggle} />
            <div className="flex flex-col gap-5 lg:col-span-4">
              <FundsMixCard totals={scoped ?? analytics.totals} />
              <AttentionCard deficits={deficits(analytics.departments)} selected={highlightedKey} onSelect={toggle} />
            </div>
          </div>
          <DepartmentBreakdownTable
            key={resetCount}
            departments={analytics.departments}
            totals={analytics.totals}
            selected={highlightedKey}
            onSelect={toggle}
          />
          <TrendChart trend={analytics.trend} />
        </>
      )}
    </div>
  )
}

export default AnalyticsTab
