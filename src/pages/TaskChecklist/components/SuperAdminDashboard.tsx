import { AlertTriangle, CheckCircle2, Clock3, Download, ListChecks } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { DatePicker } from '@/components/ui/date-picker'
import { Skeleton } from '@/components/ui/skeleton'
import { useDepartmentsQuery } from '@/hooks/react-query/rbac'
import {
  useExportTaskDashboardMutation,
  useTaskChecklistsQuery,
  useTaskDashboardQuery,
  useTaskOccurrencesQuery,
  useUpcomingTasksQuery,
} from '@/hooks/react-query/taskChecklist'
import { useLocationContext } from '@/hooks/useLocation'
import type { TaskDashboardGroup } from '@/lib/types/taskChecklist'
import { cn } from '@/lib/utils'
import { AXIS_TICK, GRID, dayLabel } from '@/pages/Dashboard/components/chartUtils'
import { EmptyChart } from '@/pages/Dashboard/components/shared'
import { SCHEDULE_TYPE_LABELS, formatDateTime, periodLabel, personName } from '../constants'
import { Card2, KpiCard, PillGroup } from './dashboardShared'
import { PERIODS, STATUS_TABS, TH, pct, todayYmd, ymdDaysAgo, type PeriodDays } from './dashboardUtils'
import AllocationCard from './AllocationCard'
import { TablePagination } from './TablePagination'
import { TaskStatusBadge } from './StatusBadge'
import { TaskDialog } from './TaskDialog'
import UpcomingTasks from './UpcomingTasks'

function ExportButton({ params }: { params: Record<string, string> }) {
  const exportReport = useExportTaskDashboardMutation()
  return (
    <button
      type="button"
      disabled={exportReport.isPending}
      onClick={() => exportReport.mutate(params)}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:opacity-60"
    >
      <Download className="size-3.5" /> Export Excel
    </button>
  )
}

/** The "Department-wise performance" bars: completed / pending / overdue as shares of each department's tasks. */
function DepartmentBars({
  rows,
  selectedId,
  onOpen,
}: {
  rows: TaskDashboardGroup[]
  selectedId: string
  onOpen: (id: string | null) => void
}) {
  if (rows.length === 0) return <EmptyChart message="No department tasks in this period" />
  return (
    <div className="flex flex-1 flex-col justify-center space-y-1">
      {rows.map((d) => {
        const total = Math.max(d.total, 1)
        const share = (n: number) => `${(n / total) * 100}%`
        return (
          <button
            key={d.id ?? d.name}
            type="button"
            onClick={() => onOpen(d.id)}
            className={cn(
              'group -mx-3 w-[calc(100%+1.5rem)] rounded-xl p-3 text-left transition hover:bg-slate-50',
              selectedId && selectedId === d.id && 'bg-indigo-50/60 ring-1 ring-[#4F46E5]/25',
            )}
          >
            <span className="mb-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-bold text-slate-900 transition group-hover:text-[#4F46E5]">
                  {d.name}
                </span>
                <span className="hidden text-[11px] text-slate-400 sm:inline">
                  · {d.completed}/{d.total} tasks done
                </span>
              </span>
              <span
                className={cn(
                  'font-extrabold tabular-nums',
                  d.completionRate >= 90
                    ? 'text-[#10B981]'
                    : d.completionRate >= 80
                      ? 'text-slate-800'
                      : 'text-[#F59E0B]',
                )}
              >
                {pct(d.completionRate)}
              </span>
            </span>
            <span className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <span className="h-full bg-[#10B981] transition-all duration-500" style={{ width: share(d.completed) }} />
              <span className="h-full bg-[#F59E0B] transition-all duration-500" style={{ width: share(d.pending) }} />
              <span
                className="h-full bg-[#F43F5E] transition-all duration-500"
                style={{ width: share(d.overdue + d.missed) }}
              />
            </span>
          </button>
        )
      })}
    </div>
  )
}

function ActiveChecklistsKpi({ departments }: { departments: number }) {
  const { data } = useTaskChecklistsQuery({ status: 'ACTIVE', page: 1, limit: 1 })
  return (
    <KpiCard
      label="Active checklists"
      value={data?.pagination.total ?? '—'}
      icon={ListChecks}
      tone="indigo"
      footer={`Across ${departments} department${departments === 1 ? '' : 's'} with tasks`}
    />
  )
}

/** Super Admin dashboard: filters, four KPIs, department bars + compliance trend, and the latest tasks table. */
export default function SuperAdminDashboard() {
  const { accessibleLocations, selectedLocationId } = useLocationContext()
  const { data: departments = [] } = useDepartmentsQuery()
  const [days, setDays] = useState<PeriodDays>(30)
  const [departmentId, setDepartmentId] = useState('')
  const [scope, setScope] = useState('')
  const [tab, setTab] = useState('all')
  const [page, setPage] = useState(1)
  const [date, setDate] = useState(todayYmd)
  const [limit, setLimit] = useState(10)
  const [openId, setOpenId] = useState<string | null>(null)
  const tableRef = useRef<HTMLDivElement>(null)

  const params = useMemo(
    () => ({
      from: ymdDaysAgo(days),
      to: todayYmd(),
      ...(departmentId ? { departmentId } : {}),
      ...(scope ? { scope } : {}),
    }),
    [days, departmentId, scope],
  )
  const { data, isLoading, isError, refetch } = useTaskDashboardQuery('super-admin', params)
  const statuses = STATUS_TABS.find((t) => t.value === tab)?.statuses
  const tasks = useTaskOccurrencesQuery({
    bucket: 'all',
    page,
    limit,
    ...(statuses ? { status: statuses } : {}),
    ...(date ? { from: date, to: date, dateField: 'active' as const } : {}),
    ...(departmentId ? { departmentId } : {}),
  })
  // Tasks that have not opened yet are pending, so only those two tabs preview them
  const previews = date > todayYmd() && (tab === 'all' || tab === 'pending')
  const upcoming = useUpcomingTasksQuery({ date, ...(departmentId ? { departmentId } : {}) }, previews)
  const upcomingTasks = previews ? (upcoming.data ?? []) : []

  const trend = data?.trend ?? []
  const hasTrend = trend.some((t) => t.total > 0)
  const attention = data ? data.summary.overdue + data.summary.missed : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">Filter:</span>
          <NativeSelect
            aria-label="Department"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value)
              setPage(1)
            }}
            className="rounded-xl bg-slate-50 text-xs font-semibold"
          >
            <NativeSelectOption value="">All departments ({departments.length})</NativeSelectOption>
            {departments.map((d) => (
              <NativeSelectOption key={d.id} value={d.id}>
                {d.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Property"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="rounded-xl bg-slate-50 text-xs font-semibold"
          >
            <NativeSelectOption value="">This property</NativeSelectOption>
            <NativeSelectOption value="ALL">All properties</NativeSelectOption>
            {accessibleLocations
              .filter((l) => l.id !== selectedLocationId)
              .map((l) => (
                <NativeSelectOption key={l.id} value={l.id}>
                  {l.property_name}
                </NativeSelectOption>
              ))}
          </NativeSelect>
          <ExportButton params={params} />
        </div>
        <PillGroup<PeriodDays>
          label="Period"
          value={days}
          onChange={setDays}
          options={PERIODS.map((p) => ({ value: p.days, label: p.label }))}
        />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : isError || !data ? (
        <div className="rounded-2xl border border-rose-100 bg-rose-50 p-6 text-center text-sm text-rose-700">
          The dashboard could not be loaded.{' '}
          <button type="button" className="font-semibold underline" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Overall completion"
              value={pct(data.summary.completionRate)}
              icon={CheckCircle2}
              tone="emerald"
              footer={
                <span className="flex items-center gap-2">
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#059669]">
                    {pct(data.summary.onTimeRate)} on time
                  </span>
                  {data.summary.completed} of {data.summary.total} tasks
                </span>
              }
            />
            <ActiveChecklistsKpi departments={data.byDepartment.length} />
            <KpiCard
              label="Pending / due soon"
              value={data.summary.pending}
              icon={Clock3}
              tone="amber"
              footer="Reminders go out as in-app and push alerts"
            />
            <KpiCard
              label="Overdue & missed"
              value={attention}
              icon={AlertTriangle}
              tone="rose"
              footer={
                <span className="font-semibold text-[#F43F5E] group-hover:underline">
                  Click to filter overdue tasks ↓
                </span>
              }
              onClick={() => {
                setTab(data.summary.overdue > 0 ? 'overdue' : 'missed')
                setDate('')
                setPage(1)
                tableRef.current?.scrollIntoView({ behavior: 'smooth' })
              }}
            />
          </div>

          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
            <Card2
              className="flex flex-col lg:col-span-8"
              bodyClassName="flex flex-1 flex-col p-5"
              title="Department-wise performance"
              subtitle="Click a department to filter the whole dashboard to it."
              action={
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="flex items-center gap-1">
                    <span className="size-2.5 rounded-sm bg-[#10B981]" /> Completed
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="size-2.5 rounded-sm bg-[#F59E0B]" /> Pending
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="size-2.5 rounded-sm bg-[#F43F5E]" /> Overdue / missed
                  </span>
                </div>
              }
            >
              <DepartmentBars
                rows={data.byDepartment}
                selectedId={departmentId}
                onOpen={(id) => {
                  setDepartmentId((current) => (id && current !== id ? id : ''))
                  setPage(1)
                }}
              />
            </Card2>

            <Card2
              className="flex flex-col lg:col-span-4"
              bodyClassName="flex flex-1 flex-col p-5"
              title="Compliance trend"
              subtitle="Share of tasks completed, by due day"
            >
              <div className="min-h-60 flex-1">
                {hasTrend ? (
                  <ChartContainer
                    config={{ completionRate: { label: 'Completed %', color: '#10B981' } }}
                    className="aspect-auto h-full min-h-60 w-full"
                  >
                    <AreaChart data={trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke={GRID} />
                      <XAxis
                        dataKey="date"
                        tickFormatter={dayLabel}
                        tickLine={false}
                        axisLine={false}
                        tick={AXIS_TICK}
                        minTickGap={16}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tickLine={false}
                        axisLine={false}
                        tick={AXIS_TICK}
                        width={48}
                      />
                      <ChartTooltip content={<ChartTooltipContent labelFormatter={(v) => dayLabel(String(v))} />} />
                      <Area
                        dataKey="completionRate"
                        type="monotone"
                        stroke="var(--color-completionRate)"
                        fill="var(--color-completionRate)"
                        fillOpacity={0.15}
                        strokeWidth={2.5}
                      />
                    </AreaChart>
                  </ChartContainer>
                ) : (
                  <EmptyChart message="No tasks fell due in this period" />
                )}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-500">Period average</span>
                <span className="font-bold text-[#0F172A] tabular-nums">{pct(data.summary.completionRate)}</span>
              </div>
            </Card2>
          </div>

          <AllocationCard
            key={JSON.stringify(params)}
            kind="super-admin"
            filters={params}
            subtitle={
              departmentId
                ? 'Individual and team-wise completion within the selected department.'
                : 'Individual and team-wise completion across all departments.'
            }
          />
        </>
      )}

      <div ref={tableRef} className="scroll-mt-24">
        <Card2
          title="Recent escalations & active tasks"
          subtitle={
            departmentId
              ? 'Tasks of the selected department for the chosen date.'
              : 'Tasks at this property for the chosen date.'
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <DatePicker
                aria-label="Tasks due on"
                placeholder="Any due date"
                className="w-40"
                value={date}
                onChange={(v) => {
                  setDate(v)
                  setPage(1)
                }}
              />
              <PillGroup
                label="Task status"
                value={tab}
                onChange={(v) => {
                  setTab(v)
                  setPage(1)
                }}
                options={STATUS_TABS.map((t) => ({ value: t.value, label: t.label }))}
              />
            </div>
          }
        >
          <UpcomingTasks tasks={upcomingTasks} failed={previews && upcoming.isError} />
          <div className={cn('overflow-x-auto', upcomingTasks.length > 0 && !tasks.data?.items.length && 'hidden')}>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80">
                  <th className={cn(TH, 'px-5')}>Task &amp; department</th>
                  <th className={TH}>Recurrence</th>
                  <th className={TH}>Assigned to</th>
                  <th className={TH}>Due time</th>
                  <th className={TH}>Status</th>
                  <th className={cn(TH, 'px-5 text-right')}>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {tasks.isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-6">
                      <Skeleton className="h-10 w-full rounded-xl" />
                    </td>
                  </tr>
                ) : (tasks.data?.items ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                      No tasks match this filter.
                    </td>
                  </tr>
                ) : (
                  (tasks.data?.items ?? []).map((t) => (
                    <tr key={t.id} className="transition hover:bg-slate-50/80">
                      <td className="px-5 py-3.5">
                        <p className="text-sm font-semibold text-[#0F172A]">{t.checklist?.title}</p>
                        <p className="text-[11px] text-slate-500">{t.department?.name ?? 'No department'}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        {t.checklist && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {SCHEDULE_TYPE_LABELS[t.checklist.scheduleType]}
                          </span>
                        )}
                        {t.checklist && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            For {periodLabel(t.checklist.scheduleType, t.scheduledFor)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                        {t.assignee ? personName(t.assignee) : t.sharedWith?.join(', ') || 'Shared'}
                        {t.handedOffTo && (
                          <span className="mt-0.5 block text-[11px] font-semibold text-[#7C3AED]">
                            → handed off to {personName(t.handedOffTo)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums">
                        <p>{formatDateTime(t.dueAt)}</p>
                        <p className="text-[11px] text-slate-400">opens {formatDateTime(t.scheduledFor)}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <TaskStatusBadge status={t.status} late={t.completedOnTime} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setOpenId(t.id)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#4F46E5] hover:text-[#4F46E5]"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {tasks.data && (
            <TablePagination
              page={tasks.data.pagination.page}
              limit={tasks.data.pagination.limit}
              total={tasks.data.pagination.total}
              totalPages={tasks.data.pagination.totalPages}
              onPage={setPage}
              onLimit={(n) => {
                setLimit(n)
                setPage(1)
              }}
            />
          )}
        </Card2>
      </div>
      <TaskDialog id={openId} mode="auto" onClose={() => setOpenId(null)} />
    </div>
  )
}
