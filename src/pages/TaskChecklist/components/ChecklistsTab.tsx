import {
  Archive,
  ArchiveRestore,
  Camera,
  ChevronDown,
  ClipboardList,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  UserPlus,
  X,
} from 'lucide-react'
import { Fragment, useState } from 'react'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { useDepartmentsQuery } from '@/hooks/react-query/rbac'
import {
  useDeleteTaskChecklistMutation,
  useRemoveTaskAssignmentMutation,
  useSetTaskChecklistStatusMutation,
  useTaskChecklistsQuery,
  useTaskScopeQuery,
} from '@/hooks/react-query/taskChecklist'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import type { TaskChecklist, TaskChecklistStatus, TaskScheduleType, TaskStatusFilter } from '@/lib/types/taskChecklist'
import { cn } from '@/lib/utils'
import {
  CHECKLIST_STATUS_LABELS,
  OCCURRENCE_STATUS_LABELS,
  SCHEDULE_TYPE_LABELS,
  describeAssignment,
  describeSchedule,
  formatDateTime,
  timeAgo,
  departmentsOf,
} from '../constants'
import { AssignDialog } from './AssignDialog'
import { ChecklistFormDialog } from './ChecklistFormDialog'
import { Card2, PillGroup } from './dashboardShared'
import { TH, todayYmd } from './dashboardUtils'
import { TablePagination } from './TablePagination'
import { ChecklistStatusBadge, TaskStatusBadge } from './StatusBadge'

const MAX_ASSIGNEES = 2
const COLUMNS = 7

/** One look for every filter dropdown, so the row reads as a single toolbar. */
const FILTER_SELECT =
  'min-w-40 [&>select]:h-9 [&>select]:rounded-xl [&>select]:bg-slate-50 [&>select]:text-xs [&>select]:font-semibold'

const TASK_STATUS_FILTERS: TaskStatusFilter[] = [
  'PENDING',
  'IN_PROGRESS',
  'AWAITING_APPROVAL',
  'OVERDUE',
  'COMPLETED',
  'MISSED',
  'NONE',
]

const STATUS_OPTIONS: ReadonlyArray<{ value: TaskChecklistStatus | ''; label: string }> = [
  { value: '', label: 'All' },
  ...(Object.keys(CHECKLIST_STATUS_LABELS) as TaskChecklistStatus[]).map((s) => ({
    value: s,
    label: CHECKLIST_STATUS_LABELS[s],
  })),
]

const ITEM_MENU = 'rounded-xl px-3 py-2 text-xs font-semibold'

/** Whether the work behind a checklist got done: how its latest task stands, and the tally so far. */
function LatestTask({ progress, ranged }: { progress: TaskChecklist['progress']; ranged: boolean }) {
  const latest = progress?.latest
  // With a date range, a listed checklist with no task in it is one still to open
  if (!progress || !latest) return <span className="text-xs text-slate-400">{ranged ? 'Upcoming' : 'No task yet'}</span>
  const done = latest.status === 'COMPLETED'
  return (
    <div className="space-y-1">
      <TaskStatusBadge status={latest.status} />
      <p className="text-[11px] text-slate-500">
        {done ? `Done ${formatDateTime(latest.completedAt)}` : `Due ${formatDateTime(latest.dueAt)}`}
      </p>
      {latest.total > 1 && (
        <p className="text-[11px] text-slate-500">
          {latest.completed} of {latest.total} people done
        </p>
      )}
      {progress.total > 1 && (
        <p className="text-[11px] font-semibold text-slate-600">
          {progress.completed} of {progress.total} tasks completed
          {progress.missed + progress.overdue > 0 ? ` · ${progress.missed + progress.overdue} late or missed` : ''}
        </p>
      )}
    </div>
  )
}

function ChecklistRow({
  checklist,
  canManage,
  ranged,
  onEdit,
  onAssign,
  onDelete,
}: {
  checklist: TaskChecklist
  canManage: boolean
  ranged: boolean
  onEdit: () => void
  onAssign: () => void
  onDelete: () => void
}) {
  const setStatus = useSetTaskChecklistStatusMutation()
  const removeAssignment = useRemoveTaskAssignmentMutation()
  const [showItems, setShowItems] = useState(false)
  const [showAllPeople, setShowAllPeople] = useState(false)
  const change = (status: TaskChecklistStatus) => setStatus.mutate({ id: checklist.id, status })
  const items = checklist.items ?? []
  const assignments = checklist.assignments ?? []
  const visible = showAllPeople ? assignments : assignments.slice(0, MAX_ASSIGNEES)
  const hidden = assignments.length - visible.length
  const archived = checklist.status === 'ARCHIVED'
  const locked = !!checklist.completed
  const lockedHint = 'This one-time checklist is completed, so it can no longer be changed'

  return (
    <Fragment>
      <tr className={cn('align-top transition hover:bg-slate-50/80', archived && 'bg-slate-50/60')}>
        <td className="px-5 py-3.5">
          <p className={cn('text-sm font-semibold text-[#0F172A]', archived && 'text-slate-500')}>{checklist.title}</p>
          <p className="text-[11px] text-slate-500">
            {checklist.department?.name ?? 'No department'}
            {checklist.createdAt ? ` · Created ${timeAgo(checklist.createdAt)}` : ''}
          </p>
        </td>
        <td className="px-4 py-3.5">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
            {SCHEDULE_TYPE_LABELS[checklist.scheduleType]}
          </span>
          <p className="mt-1 max-w-52 text-[11px] text-slate-500">
            {describeSchedule(checklist.scheduleType, checklist.scheduleConfig, checklist.startDate)}
          </p>
        </td>
        <td className="px-4 py-3.5">
          <button
            type="button"
            aria-expanded={showItems}
            aria-label={`${items.length} items, show list`}
            onClick={() => setShowItems((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md text-xs font-semibold text-slate-700 hover:text-[#4F46E5]"
          >
            {items.length}
            <ChevronDown className={cn('size-3.5 transition-transform', showItems && 'rotate-180')} />
          </button>
        </td>
        <td className="px-4 py-3.5">
          {assignments.length > 0 ? (
            <ul className="flex max-w-80 flex-wrap gap-1.5">
              {visible.map((a) => (
                <li
                  key={a.id}
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-indigo-100 bg-indigo-50 py-0.5 pr-1 pl-2.5 text-[11px] font-semibold text-[#4F46E5]"
                >
                  <span className="truncate">{describeAssignment(a)}</span>
                  {locked ? (
                    <span className="w-1" aria-hidden />
                  ) : (
                    <button
                      type="button"
                      aria-label="Remove assignment"
                      disabled={removeAssignment.isPending}
                      onClick={() => removeAssignment.mutate(a.id)}
                      className="rounded-full p-0.5 text-[#4F46E5]/50 transition-colors hover:bg-[#4F46E5]/15 hover:text-[#4F46E5]"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </li>
              ))}
              {hidden > 0 && (
                <li>
                  <button
                    type="button"
                    onClick={() => setShowAllPeople(true)}
                    className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
                  >
                    +{hidden} more
                  </button>
                </li>
              )}
            </ul>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              <TriangleAlert className="size-3" /> Not assigned
            </span>
          )}
        </td>
        <td className="px-4 py-3.5">
          <LatestTask progress={checklist.progress} ranged={ranged} />
        </td>
        <td className="px-4 py-3.5">
          <ChecklistStatusBadge status={checklist.status} />
        </td>
        <td className="px-5 py-3.5">
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onAssign}
              disabled={locked}
              title={locked ? lockedHint : undefined}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:text-[#0F172A]"
            >
              <UserPlus className="size-3.5" /> Assign
            </button>
            {canManage && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="More actions"
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-[#4F46E5] hover:text-[#4F46E5]"
                >
                  <MoreVertical className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 rounded-2xl border border-slate-100 p-1.5 shadow-xl">
                  <DropdownMenuItem
                    className={ITEM_MENU}
                    disabled={locked}
                    title={locked ? lockedHint : undefined}
                    onClick={onEdit}
                  >
                    <Pencil /> Edit
                  </DropdownMenuItem>
                  {checklist.status === 'ACTIVE' ? (
                    <DropdownMenuItem
                      className={ITEM_MENU}
                      disabled={setStatus.isPending || locked}
                      title={locked ? lockedHint : undefined}
                      onClick={() => change('PAUSED')}
                    >
                      <Pause /> Pause
                    </DropdownMenuItem>
                  ) : !archived ? (
                    <DropdownMenuItem
                      className={ITEM_MENU}
                      disabled={setStatus.isPending || locked}
                      title={locked ? lockedHint : undefined}
                      onClick={() => change('ACTIVE')}
                    >
                      <Play /> {checklist.status === 'DRAFT' ? 'Publish' : 'Resume'}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      className={ITEM_MENU}
                      disabled={setStatus.isPending || locked}
                      title={locked ? lockedHint : undefined}
                      onClick={() => change('ACTIVE')}
                    >
                      <ArchiveRestore /> Restore
                    </DropdownMenuItem>
                  )}
                  {!archived && (
                    <DropdownMenuItem
                      className={ITEM_MENU}
                      disabled={setStatus.isPending}
                      onClick={() => change('ARCHIVED')}
                    >
                      <Archive /> Archive
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem variant="destructive" className={ITEM_MENU} onClick={onDelete}>
                    <Trash2 /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </td>
      </tr>
      {showItems && (
        <tr className="bg-slate-50/70">
          <td colSpan={COLUMNS} className="px-5 py-3">
            {items.length === 0 ? (
              <p className="text-xs text-slate-500">No items.</p>
            ) : (
              <ol className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
                {items.map((item, index) => (
                  <li key={item.id} className="flex items-start gap-2.5 text-xs text-slate-700">
                    <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-bold text-slate-500 ring-1 ring-slate-200">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      {item.title}
                      {item.isMandatory && (
                        <span className="ml-1.5 text-[10px] font-semibold text-rose-500">Required</span>
                      )}
                      {item.requiresEvidence && (
                        <Camera className="ml-1.5 inline size-3 text-slate-400" aria-label="Photo evidence required" />
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </td>
        </tr>
      )}
    </Fragment>
  )
}

/** All checklists at this property as a table, newest first, with filters and create / edit / assign / pause. */
export default function ChecklistsTab() {
  const access = useResourceAccess(RESOURCE.TASK_CHECKLIST_CHECKLISTS)
  const { data: allDepartments = [] } = useDepartmentsQuery()
  const { data: scope } = useTaskScopeQuery()
  // A department admin sees (and filters) only their own department's checklists
  const restricted = !!scope && !scope.all
  const departments = restricted ? scope.departments : allDepartments
  const [status, setStatus] = useState<TaskChecklistStatus | ''>('')
  const [scheduleType, setScheduleType] = useState<TaskScheduleType | ''>('')
  const [taskStatus, setTaskStatus] = useState<TaskStatusFilter | ''>('')
  const [departmentId, setDepartmentId] = useState('')
  const [search, setSearch] = useState('')
  // null = not picked yet: today, except on the tabs whose checklists create no tasks and would come up empty
  const [pickedFrom, setTaskFrom] = useState<string | null>(null)
  const [pickedTo, setTaskTo] = useState<string | null>(null)
  const defaultDate = status === '' || status === 'ACTIVE' ? todayYmd() : ''
  const taskFrom = pickedFrom ?? defaultDate
  const taskTo = pickedTo ?? defaultDate
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [form, setForm] = useState<{ open: boolean; checklist: TaskChecklist | null }>({ open: false, checklist: null })
  const [assigning, setAssigning] = useState<TaskChecklist | null>(null)
  const [deleting, setDeleting] = useState<TaskChecklist | null>(null)
  const remove = useDeleteTaskChecklistMutation()

  const { data, isLoading } = useTaskChecklistsQuery({
    page,
    limit,
    ...(status ? { status } : {}),
    ...(scheduleType ? { scheduleType } : {}),
    ...(taskStatus ? { taskStatus } : {}),
    ...(departmentId ? { departmentId } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(taskFrom ? { taskFrom } : {}),
    ...(taskTo ? { taskTo } : {}),
  })
  const checklists = data?.items ?? []
  const pagination = data?.pagination
  const filtered = !!(status || scheduleType || taskStatus || departmentId || search.trim() || taskFrom || taskTo)
  const reset = () => setPage(1)

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="h-9 rounded-xl bg-slate-50 pl-9 text-xs"
              placeholder="Search checklists by title"
              aria-label="Search checklists"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                reset()
              }}
            />
          </div>
          <PillGroup<TaskChecklistStatus | ''>
            label="Filter by status"
            value={status}
            onChange={(v) => {
              setStatus(v)
              reset()
            }}
            options={STATUS_OPTIONS}
          />
          {access.canCreate && (
            <Button
              className="h-9 rounded-xl bg-[#0F172A] px-4 text-white shadow-md hover:bg-slate-800"
              onClick={() => setForm({ open: true, checklist: null })}
            >
              <Plus /> New checklist
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
          <span className="mr-1 inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
            <SlidersHorizontal className="size-3.5" /> Filters
          </span>
          {departments.length > 1 && (
            <NativeSelect
              aria-label="Filter by department"
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value)
                reset()
              }}
              className={FILTER_SELECT}
            >
              <NativeSelectOption value="">All departments</NativeSelectOption>
              {departments.map((d) => (
                <NativeSelectOption key={d.id} value={d.id}>
                  {d.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
          <NativeSelect
            aria-label="Filter by recurrence"
            value={scheduleType}
            onChange={(e) => {
              setScheduleType(e.target.value as TaskScheduleType | '')
              reset()
            }}
            className={FILTER_SELECT}
          >
            <NativeSelectOption value="">All recurrences</NativeSelectOption>
            {(Object.keys(SCHEDULE_TYPE_LABELS) as TaskScheduleType[]).map((t) => (
              <NativeSelectOption key={t} value={t}>
                {SCHEDULE_TYPE_LABELS[t]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Filter by task status"
            value={taskStatus}
            onChange={(e) => {
              setTaskStatus(e.target.value as TaskStatusFilter | '')
              reset()
            }}
            className={FILTER_SELECT}
          >
            <NativeSelectOption value="">All task statuses</NativeSelectOption>
            {TASK_STATUS_FILTERS.map((s) => (
              <NativeSelectOption key={s} value={s}>
                {s === 'NONE' ? 'No task yet' : OCCURRENCE_STATUS_LABELS[s]}
              </NativeSelectOption>
            ))}
          </NativeSelect>

          <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden />

          <div className="flex items-center gap-2" role="group" aria-label="Task date range">
            <span className="text-xs font-semibold text-slate-500">Task date</span>
            <div className="w-36">
              <Input
                id="tc-task-from"
                type="date"
                aria-label="Tasks from"
                placeholder="From"
                value={taskFrom}
                {...(taskTo ? { max: taskTo } : {})}
                onChange={(e) => {
                  setTaskFrom(e.target.value)
                  reset()
                }}
              />
            </div>
            <span className="text-xs text-slate-400">to</span>
            <div className="w-36">
              <Input
                id="tc-task-to"
                type="date"
                aria-label="Tasks to"
                placeholder="To"
                value={taskTo}
                {...(taskFrom ? { min: taskFrom } : {})}
                onChange={(e) => {
                  setTaskTo(e.target.value)
                  reset()
                }}
              />
            </div>
          </div>

          {filtered && (
            <button
              type="button"
              onClick={() => {
                setStatus('')
                setScheduleType('')
                setTaskStatus('')
                setDepartmentId('')
                setSearch('')
                setTaskFrom('')
                setTaskTo('')
                reset()
              }}
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#4F46E5] transition hover:bg-indigo-50"
            >
              <X className="size-3.5" /> Clear filters
            </button>
          )}
        </div>
      </div>

      <Card2
        title="Checklists"
        subtitle={
          pagination
            ? `${pagination.total} checklist${pagination.total === 1 ? '' : 's'} · newest first`
            : 'Newest first'
        }
      >
        {isLoading ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : checklists.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No checklists"
            description={
              filtered ? 'Nothing matches these filters.' : 'Create the first recurring checklist for this property.'
            }
            {...(access.canCreate && !filtered
              ? {
                  action: {
                    label: 'New checklist',
                    onClick: () => setForm({ open: true, checklist: null }),
                    icon: Plus,
                  },
                }
              : {})}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80">
                  <th className={cn(TH, 'px-5')}>Checklist &amp; department</th>
                  <th className={TH}>Recurrence</th>
                  <th className={TH}>Items</th>
                  <th className={TH}>Assigned to</th>
                  <th className={TH}>Latest task</th>
                  <th className={TH}>Status</th>
                  <th className={cn(TH, 'px-5 text-right')}>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {checklists.map((c) => (
                  <ChecklistRow
                    key={c.id}
                    checklist={c}
                    ranged={!!(taskFrom || taskTo)}
                    canManage={access.canUpdate}
                    onEdit={() => setForm({ open: true, checklist: c })}
                    onAssign={() => setAssigning(c)}
                    onDelete={() => setDeleting(c)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination && !isLoading && (
          <TablePagination
            page={pagination.page}
            limit={pagination.limit}
            total={pagination.total}
            totalPages={pagination.totalPages}
            onPage={setPage}
            onLimit={(n) => {
              setLimit(n)
              setPage(1)
            }}
          />
        )}
      </Card2>

      <ChecklistFormDialog
        open={form.open}
        checklist={form.checklist}
        onClose={() => setForm({ open: false, checklist: null })}
      />
      <AssignDialog
        checklist={assigning}
        lockedDepartmentIds={
          restricted && assigning ? departmentsOf(assigning).filter((id) => departments.some((d) => d.id === id)) : null
        }
        onClose={() => setAssigning(null)}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete checklist?"
        description={`“${deleting?.title}” and its open tasks will be removed. Completed history is kept for reports.`}
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  )
}
