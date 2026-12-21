import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import type { DepartmentAnalytics } from '@/lib/types/pettyCash'
import { AXIS_TICK, GRID, formatINR, formatINRCompact } from '@/pages/Dashboard/components/chartUtils'
import { COLOR } from './analyticsConstants'

const config = { net: { label: 'Net position' } } as ChartConfig
const ROW = 36

/** ₹20K, with the minus first for money owed. */
const signedCompact = (value: number) => `${value < 0 ? '-' : ''}${formatINRCompact(Math.abs(value))}`

/** One bar of net per department, best first: green above zero, rose below. The sign is also in the axis and tooltip. */
const NetVarianceChart = ({ departments }: { departments: DepartmentAnalytics[] }) => {
  const sorted = [...departments].sort((a, b) => b.net - a.net)
  return (
    <ChartContainer
      config={config}
      className="aspect-auto w-full"
      style={{ height: Math.max(260, sorted.length * ROW + 40) }}
    >
      <BarChart data={sorted} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tickFormatter={signedCompact} tickLine={false} axisLine={false} tick={AXIS_TICK} />
        <YAxis
          type="category"
          dataKey="label"
          width={130}
          tickLine={false}
          axisLine={false}
          tick={{ ...AXIS_TICK, fill: '#334155', fontWeight: 600 }}
          interval={0}
        />
        <ReferenceLine x={0} stroke="#94a3b8" />
        <ChartTooltip
          cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
          content={
            <ChartTooltipContent
              hideLabel={false}
              formatter={(value) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">Net position</span>
                  <span className="font-mono font-medium text-foreground tabular-nums">
                    {Number(value) < 0 ? '-' : ''}
                    {formatINR(Math.abs(Number(value)))}
                  </span>
                </div>
              )}
            />
          }
        />
        <Bar dataKey="net" radius={5} barSize={18}>
          {sorted.map((d) => (
            <Cell key={d.key} fill={d.net < 0 ? COLOR.expense : COLOR.added} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

export default NetVarianceChart
