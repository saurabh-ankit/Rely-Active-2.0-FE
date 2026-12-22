import type { AnalyticsTrendPoint } from '@/lib/types/pettyCash'
import { SeriesBars } from '@/pages/Dashboard/components/analyticsShared'
import { formatINRCompact, monthLabel } from '@/pages/Dashboard/components/chartUtils'
import { MEASURES } from './analyticsConstants'

const SERIES = MEASURES.map((m) => ({ key: m.key, label: m.label, color: m.color }))

/** "Month by month": the same three measures per month of the chosen period (all departments). */
const TrendChart = ({ trend }: { trend: AnalyticsTrendPoint[] }) => (
  <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
    <div className="mb-4">
      <h3 className="text-base font-bold text-slate-900">Month by month</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Budget added, expense and money added by residents, for each month of the period.
      </p>
    </div>
    <SeriesBars
      data={trend}
      xKey="month"
      series={SERIES}
      xFormat={monthLabel}
      yFormat={formatINRCompact}
      empty="No activity in this period"
      height="h-64"
    />
  </section>
)

export default TrendChart
