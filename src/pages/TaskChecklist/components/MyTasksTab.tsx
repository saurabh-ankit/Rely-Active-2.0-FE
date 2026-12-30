import { CheckCircle2, ClipboardCheck, Clock3, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { EmptyState } from '@/components/common/EmptyState'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useMyUpcomingTasksQuery, useTaskOccurrencesQuery } from '@/hooks/react-query/taskChecklist'
import type { TaskOccurrence } from '@/lib/types/taskChecklist'
import { cn } from '@/lib/utils'
import { OCCURRENCE_STATUS_ACCENT, dueCountdown, formatDateTime, opensCountdown, personName } from '../constants'
import { SCHEDULE_ICONS } from '../scheduleIcons'
import { TaskStatusBadge } from './StatusBadge'
import { todayYmd } from './dashboardUtils'
import { TaskDetail } from './TaskDialog'

/** The open list is loaded in one go so the stats strip and the search cover everything still to do. */
const OPEN_LIMIT = 100
const PAGE_SIZE = 10

const isFinished = (task: TaskOccurrence) =>
  task.status === 'COMPLETED' || task.status === 'MISSED' || task.status === 'CANCELLED'

function progressOf(task: TaskOccurrence) {
  const items = task.items ?? []
  const done = items.filter(
    (i) => i.status === 'DONE' || i.status === 'SKIPPED' || i.status === 'NOT_APPLICABLE',
  ).length
  return { done, total: items.length }
}

const TONE_TEXT = { ok: 'text-slate-500', soon: 'text-amber-600', late: 'text-rose-600' } as const

/** What the card's caption says: when it opens, how long is left, or how it ended. */
function captionOf(task: TaskOccurrence, now: Date): { text: string; className: string } {
  if (!isFinished(task)) {
    const opensIn = opensCountdown(task.scheduledFor, now)
    if (opensIn) return { text: opensIn, className: 'text-[#7C3AED]' }
    const countdown = dueCountdown(task.dueAt, now)
    return { text: countdown.text, className: TONE_TEXT[countdown.tone] }
  }
  return {
    text:
      task.status === 'COMPLETED'
        ? `Done ${formatDateTime(task.completedAt)}`
        : `${task.status === 'MISSED' ? 'Missed' : 'Cancelled'} · was due ${formatDateTime(task.dueAt)}`,
    className: task.status === 'COMPLETED' ? 'text-emerald-600' : 'text-slate-500',
  }
}

function TaskCard({
  task,
  now,
  selected,
  onSelect,
}: {
  task: TaskOccurrence
  now: Date
  selected: boolean
  onSelect: () => void
}) {
  const { done, total } = progressOf(task)
  const caption = captionOf(task, now)
  const pct = total > 0 ? Math.round((done / total) * 100) : task.status === 'COMPLETED' ? 100 : 0
  const ScheduleIcon = task.checklist ? SCHEDULE_ICONS[task.checklist.scheduleType] : Clock3

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected}
      className={cn(
        'relative flex w-full items-start gap-3 overflow-hidden rounded-2xl border bg-white p-3.5 pl-4 text-left transition',
        selected
          ? 'border-[#7C3AED] shadow-md ring-2 ring-[#7C3AED]/15'
          : 'border-slate-200 shadow-sm hover:border-[#7C3AED]/40 hover:shadow-md',
      )}
    >
      <span className={cn('absolute inset-y-0 left-0 w-1', OCCURRENCE_STATUS_ACCENT[task.status])} aria-hidden />
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl',
          task.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-600' : 'bg-violet-50 text-[#7C3AED]',
        )}
      >
        {task.status === 'COMPLETED' ? <CheckCircle2 className="size-5" /> : <ScheduleIcon className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="truncate text-sm font-bold text-[#0F172A]">{task.checklist?.title}</span>
          <TaskStatusBadge status={task.status} late={task.completedOnTime} />
        </span>
        <span className="mt-0.5 block truncate text-[10px] font-bold tracking-wider uppercase">
          <span className="text-slate-400">{task.department?.name ?? 'General'}</span>
          {task.handedOffToUserId && (
            <>
              <span className="text-slate-300"> · </span>
              <span className="text-[#7C3AED]">Handed off</span>
            </>
          )}
          {caption.text && (
            <>
              <span className="text-slate-300"> · </span>
              <span className={caption.className}>{caption.text}</span>
            </>
          )}
        </span>
        <span className="mt-1 block text-[11px] text-slate-500">
          {formatDateTime(task.scheduledFor)} – {formatDateTime(task.dueAt)}
        </span>
        {total > 0 && (
          <span className="mt-2 flex items-center gap-2">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
              <span
                className={cn(
                  'block h-full rounded-full transition-all',
                  pct === 100 ? 'bg-[#10B981]' : 'bg-[#7C3AED]',
                )}
                style={{ width: `${pct}%` }}
              />
            </span>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {done}/{total} items
            </span>
          </span>
        )}
      </span>
    </button>
  )
}

function StatPill({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold', tone)}>
      {label}
      <span className="tabular-nums">({value})</span>
    </span>
  )
}

/** The tasks assigned to me: pick one on the left, work it on the right. Newest first. */
export default function MyTasksTab() {
  const [bucket, setBucket] = useState<'open' | 'history'>('open')
  // To do shows one day (today to start with); History a range, all of it to start with. '' = not limited
  const [day, setDay] = useState(todayYmd)
  const [historyFrom, setHistoryFrom] = useState('')
  const [historyTo, setHistoryTo] = useState('')
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  const from = bucket === 'open' ? day : historyFrom
  const to = bucket === 'open' ? day : historyTo
  const { data, isLoading } = useTaskOccurrencesQuery({
    mine: true,
    bucket,
    // To do is paged here, so that the search and the figures cover all of it; History is paged by the server
    page: bucket === 'open' ? 1 : page,
    limit: bucket === 'open' ? OPEN_LIMIT : PAGE_SIZE,
    ...(from || to ? { dateField: 'active' as const } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  })
  // Tasks of a later day are not created yet, so they are previewed from the schedules
  const previewing = bucket === 'open' && day > todayYmd()
  const upcoming = useMyUpcomingTasksQuery(day, previewing)
  const upcomingTasks = previewing ? (upcoming.data ?? []) : []

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const tasks = useMemo(() => data?.items ?? [], [data?.items])
  const pagination = data?.pagination

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return tasks
    return tasks.filter((task) =>
      [task.checklist?.title, task.department?.name, task.assignee ? personName(task.assignee) : '']
        .filter(Boolean)
        .some((text) => text!.toLowerCase().includes(q)),
    )
  }, [tasks, search])

  // Stats describe everything still to do, whatever the search says
  const stats = useMemo(() => {
    if (bucket !== 'open') return null
    const live = tasks.filter((t) => !isFinished(t))
    const opened = live.filter((t) => !opensCountdown(t.scheduledFor, now))
    const totals = live.reduce(
      (acc, task) => {
        const { done, total } = progressOf(task)
        return { done: acc.done + done, total: acc.total + total }
      },
      { done: 0, total: 0 },
    )
    return {
      todo: pagination?.total ?? live.length,
      inProgress: live.filter((t) => t.status === 'IN_PROGRESS').length,
      pending: live.filter((t) => t.status === 'PENDING').length,
      overdue: live.filter((t) => t.status === 'OVERDUE').length,
      dueSoon: opened.filter((t) => dueCountdown(t.dueAt, now).tone === 'soon').length,
      ...totals,
    }
  }, [bucket, tasks, pagination?.total, now])

  const totalPages = bucket === 'open' ? Math.ceil(filtered.length / PAGE_SIZE) : (pagination?.totalPages ?? 0)
  // A shorter list (a task was finished, or a search typed) can leave the page number past the end
  const currentPage = Math.min(page, Math.max(totalPages, 1))
  const shown = bucket === 'open' ? filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE) : filtered
  const activeId = shown.some((t) => t.id === selectedId) ? selectedId : (shown[0]?.id ?? null)
  const goToPage = (next: number) => {
    setPage(next)
    setSelectedId(null)
  }
  const setDates = (apply: () => void) => {
    apply()
    goToPage(1)
  }
  const switchBucket = (value: 'open' | 'history') => {
    setBucket(value)
    setPage(1)
    setSelectedId(null)
  }
  const progressPct = stats && stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0

  return (
    <div className="space-y-3">
      {stats && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <StatPill label="To do" value={stats.todo} tone="border-violet-200 bg-violet-50 text-[#7C3AED]" />
            <StatPill
              label="In progress"
              value={stats.inProgress}
              tone="border-indigo-200 bg-indigo-50 text-indigo-600"
            />
            <StatPill label="Pending" value={stats.pending} tone="border-amber-200 bg-amber-50 text-amber-700" />
            {stats.overdue > 0 && (
              <StatPill label="Overdue" value={stats.overdue} tone="border-rose-200 bg-rose-50 text-rose-600" />
            )}
            <StatPill label="Due soon" value={stats.dueSoon} tone="border-orange-200 bg-orange-50 text-orange-600" />
          </div>
          {stats.total > 0 && (
            <div className="ml-auto flex min-w-56 items-center gap-2.5">
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <span
                  className="block h-full rounded-full bg-linear-to-r from-[#7C3AED] to-[#10B981] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </span>
              <span className="text-[11px] font-semibold whitespace-nowrap text-slate-500 tabular-nums">
                {stats.done}/{stats.total} items done
              </span>
            </div>
          )}
        </div>
      )}

      <div className="grid overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/60 shadow-sm lg:h-[calc(100vh-17rem)] lg:min-h-140 lg:grid-cols-[minmax(320px,38%)_1fr]">
        <aside className="flex max-h-[28rem] min-h-0 flex-col border-b border-slate-200 bg-white lg:max-h-none lg:border-r lg:border-b-0">
          <div className="space-y-3 border-b border-slate-100 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-slate-200/70 bg-slate-100 p-1 text-xs font-semibold">
                {(
                  [
                    ['open', 'To do'],
                    ['history', 'History'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => switchBucket(value)}
                    className={cn(
                      'rounded-lg px-4 py-1.5 transition',
                      bucket === value ? 'bg-[#0F172A] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {pagination && (
                <p className="text-[11px] font-medium text-slate-400">
                  {pagination.total} task{pagination.total === 1 ? '' : 's'} · newest first
                </p>
              )}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search tasks, departments or people…"
                aria-label="Search tasks"
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs outline-none transition focus:border-[#7C3AED] focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/15"
              />
            </div>
            <div className="flex items-center gap-2">
              {bucket === 'open' ? (
                <div className="min-w-0 flex-1">
                  <Input
                    type="date"
                    aria-label="Tasks of the day"
                    placeholder="All days"
                    value={day}
                    onChange={(e) => setDates(() => setDay(e.target.value))}
                  />
                </div>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <Input
                      type="date"
                      aria-label="Tasks from"
                      placeholder="From"
                      value={historyFrom}
                      {...(historyTo ? { max: historyTo } : {})}
                      onChange={(e) => setDates(() => setHistoryFrom(e.target.value))}
                    />
                  </div>
                  <span className="text-xs text-slate-400">to</span>
                  <div className="min-w-0 flex-1">
                    <Input
                      type="date"
                      aria-label="Tasks to"
                      placeholder="To"
                      value={historyTo}
                      {...(historyFrom ? { min: historyFrom } : {})}
                      onChange={(e) => setDates(() => setHistoryTo(e.target.value))}
                    />
                  </div>
                </>
              )}
              {(from || to) && (
                <button
                  type="button"
                  onClick={() =>
                    setDates(() => {
                      if (bucket === 'open') return setDay('')
                      setHistoryFrom('')
                      setHistoryTo('')
                    })
                  }
                  className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#7C3AED] hover:bg-violet-50"
                >
                  All dates
                </button>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
            {isLoading ? (
              Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)
            ) : filtered.length === 0 && upcomingTasks.length === 0 ? (
              <p className="px-2 py-10 text-center text-xs text-slate-400">
                {search
                  ? 'No task matches your search.'
                  : previewing && upcoming.isError
                    ? 'Upcoming tasks could not be loaded.'
                    : from || to
                      ? 'No tasks for these dates.'
                      : bucket === 'open'
                        ? 'Nothing to do right now.'
                        : 'No finished tasks yet.'}
              </p>
            ) : (
              <>
                {shown.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    now={now}
                    selected={task.id === activeId}
                    onSelect={() => setSelectedId(task.id)}
                  />
                ))}
                {upcomingTasks.map((task) => (
                  <div key={task.id} className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 p-3.5">
                    <span className="flex items-start justify-between gap-2">
                      <span className="truncate text-sm font-bold text-[#0F172A]">{task.checklist.title}</span>
                      <span className="shrink-0 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
                        Upcoming
                      </span>
                    </span>
                    <span className="mt-1 block text-[11px] text-slate-500">
                      {task.department?.name ?? 'General'} · {formatDateTime(task.scheduledFor)} –{' '}
                      {formatDateTime(task.dueAt)}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                className="rounded-lg border border-slate-200 px-3 py-1 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                Previous
              </button>
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => goToPage(currentPage + 1)}
                className="rounded-lg border border-slate-200 px-3 py-1 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </aside>

        <section className="flex min-h-[28rem] min-w-0 flex-col bg-white lg:min-h-0">
          {activeId ? (
            <TaskDetail
              key={activeId}
              id={activeId}
              mode="work"
              layout="pane"
              onClose={() => (bucket === 'history' ? switchBucket('open') : setSelectedId(null))}
              {...(bucket === 'history' ? { closeLabel: 'Back to To do' } : {})}
            />
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={ClipboardCheck}
                title={bucket === 'open' && !search ? "You're all caught up!" : 'No task selected'}
                description={
                  bucket === 'open' && !search
                    ? 'Tasks assigned to you show here when they come due.'
                    : 'Pick a task on the left to see its checklist.'
                }
              />
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
