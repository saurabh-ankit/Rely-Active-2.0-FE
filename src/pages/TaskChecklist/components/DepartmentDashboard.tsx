import { AlertTriangle, CheckCircle2, ChevronRight, Clock3, ListChecks, Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useExportTaskDashboardMutation,
  useTaskDashboardQuery,
  useTaskOccurrencesQuery,
  useUpcomingTasksQuery,
} from '@/hooks/react-query/taskChecklist'
import { cn } from '@/lib/utils'
import { SCHEDULE_TYPE_LABELS, formatDateTime, periodLabel, personName } from '../constants'
import AllocationCard from './AllocationCard'
import { Card2, KpiCard, PillGroup } from './dashboardShared'
import { PERIODS, STATUS_TABS, pct, todayYmd, ymdDaysAgo, type PeriodDays } from './dashboardUtils'
import { TaskStatusBadge } from './StatusBadge'
import { TaskDialog } from './TaskDialog'
import UpcomingTasks from './UpcomingTasks'

const PAGE_SIZE = 10

/**
 * Department dashboard. A department admin sees their own department (the server enforces that). A Super Admin
 * picks any department from the switcher.
 */
export default function DepartmentDashboard() {
  const [days, setDays] = useState<PeriodDays>(30)
  const [tab, setTab] = useState('all')
  const [page, setPage] = useState(1)
  const [date, setDate] = useState(todayYmd)
  const [openId, setOpenId] = useState<string | null>(null)
  const exportReport = useExportTaskDashboardMutation()

  const params = useMemo(() => ({ from: ymdDaysAgo(days), to: todayYmd() }), [days])
  const { data, isLoading, isError, refetch } = useTaskDashboardQuery('department', params)

  const statuses = STATUS_TABS.find((t) => t.value === tab)?.statuses
  const tasks = useTaskOccurrencesQuery({
    bucket: 'all',
    page,
    limit: PAGE_SIZE,
    ...(statuses ? { status: statuses } : {}),
    ...(date ? { from: date, to: date, dateField: 'active' as const } : {}),
  })
  // Tasks that have not opened yet are pending, so only those two tabs preview them
  const previews = date > todayYmd() && (tab === 'all' || tab === 'pending')
  const upcoming = useUpcomingTasksQuery({ date }, previews)
  const upcomingTasks = previews ? (upcoming.data ?? []) : []

  const name = data?.departments.length ? data.departments.map((d) => d.name).join(', ') : 'Your'
  const pagination = tasks.data?.pagination

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">{name} department</h2>
          <p className="text-xs text-slate-500">Scoped execution metrics, staff allocation and compliance.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PillGroup<PeriodDays>
            label="Period"
            value={days}
            onChange={setDays}
            options={PERIODS.map((p) => ({ value: p.days, label: p.label }))}
          />
          <Button
            variant="outline"
            size="sm"
            className="rounded-xl"
            disabled={exportReport.isPending}
            onClick={() => exportReport.mutate(params)}
          >
            <Download /> Export
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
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
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard
              label="Completion rate"
              value={pct(data.summary.completionRate)}
              icon={CheckCircle2}
              tone="emerald"
              footer={`${pct(data.summary.onTimeRate)} finished on time`}
            />
            <KpiCard
              label="Completed"
              value={data.summary.completed}
              icon={ListChecks}
              tone="indigo"
              footer={`of ${data.summary.total} tasks`}
            />
            <KpiCard label="Pending" value={data.summary.pending} icon={Clock3} tone="amber" footer="Not yet due" />
            <KpiCard
              label="Overdue / missed"
              value={data.summary.overdue + data.summary.missed}
              icon={AlertTriangle}
              tone="rose"
              footer={`${data.summary.overdue} overdue · ${data.summary.missed} missed`}
              onClick={() => {
                setTab('overdue')
                setDate('')
                setPage(1)
              }}
            />
          </div>

          <AllocationCard
            key={JSON.stringify(params)}
            kind="department"
            filters={params}
            subtitle="Individual and team-wise completion rates within this department."
          />
        </>
      )}

      <Card2
        title="Department task list"
        subtitle="Tasks for the chosen date."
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
        {tasks.isLoading ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : (tasks.data?.items ?? []).length === 0 ? (
          <p className={cn('p-8 text-center text-xs text-slate-500', upcomingTasks.length > 0 && 'hidden')}>
            No tasks found for these filters.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {(tasks.data?.items ?? []).map((t) => (
              <li
                key={t.id}
                className="flex flex-col gap-3 p-4 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-[#0F172A]">{t.checklist?.title}</h4>
                    <TaskStatusBadge status={t.status} late={t.completedOnTime} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {t.checklist
                      ? `${SCHEDULE_TYPE_LABELS[t.checklist.scheduleType]} for ${periodLabel(t.checklist.scheduleType, t.scheduledFor)} · `
                      : ''}
                    Assigned to{' '}
                    <strong className="font-semibold text-slate-700">
                      {t.assignee ? personName(t.assignee) : t.sharedWith?.join(', ') || 'a shared group'}
                    </strong>
                    {t.handedOffTo && (
                      <>
                        {' '}
                        → handed off to{' '}
                        <strong className="font-semibold text-[#7C3AED]">{personName(t.handedOffTo)}</strong>
                      </>
                    )}{' '}
                    · {formatDateTime(t.scheduledFor)} – {formatDateTime(t.dueAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenId(t.id)}
                  className="inline-flex items-center gap-1 self-start rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white transition hover:bg-slate-800 sm:self-auto"
                >
                  View details <ChevronRight className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </Card2>
      <TaskDialog id={openId} mode="auto" onClose={() => setOpenId(null)} />
    </div>
  )
}
