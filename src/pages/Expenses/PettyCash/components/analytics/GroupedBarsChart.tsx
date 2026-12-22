import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import type { DepartmentAnalytics } from '@/lib/types/pettyCash'
import { AXIS_TICK, GRID, formatINR, formatINRCompact } from '@/pages/Dashboard/components/chartUtils'
import { MEASURES } from './analyticsConstants'

const config = Object.fromEntries(MEASURES.map((m) => [m.key, { label: m.label, color: m.color }])) as ChartConfig

/** Three columns per department side by side. */
const GroupedBarsChart = ({ departments }: { departments: DepartmentAnalytics[] }) => (
  <ChartContainer config={config} className="aspect-auto h-[420px] w-full">
    <BarChart data={departments} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis
        dataKey="label"
        tickLine={false}
        axisLine={false}
        tick={AXIS_TICK}
        interval={0}
        angle={-25}
        textAnchor="end"
        height={76}
        tickFormatter={(value: string) => (value.length > 20 ? `${value.slice(0, 19)}…` : value)}
      />
      <YAxis tickFormatter={formatINRCompact} tickLine={false} axisLine={false} tick={AXIS_TICK} width={52} />
      <ChartTooltip
        cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
        content={
          <ChartTooltipContent
            formatter={(value, name) => (
              <div className="flex w-full items-center justify-between gap-4">
                <span className="text-muted-foreground">{config[String(name)]?.label ?? name}</span>
                <span className="font-mono font-medium text-foreground tabular-nums">{formatINR(Number(value))}</span>
              </div>
            )}
          />
        }
      />
      {MEASURES.map((m) => (
        <Bar key={m.key} dataKey={m.key} fill={`var(--color-${m.key})`} radius={[4, 4, 0, 0]} maxBarSize={22} />
      ))}
    </BarChart>
  </ChartContainer>
)

export default GroupedBarsChart
