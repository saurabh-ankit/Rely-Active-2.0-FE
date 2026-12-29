import { Camera, FileText, History, Loader2, RotateCcw, UserRoundPlus, X } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useEffect, useMemo, useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  useHandOffTaskMutation,
  useReopenTaskOccurrenceMutation,
  useSubmitTaskOccurrenceMutation,
  useTaskOccurrenceQuery,
} from '@/hooks/react-query/taskChecklist'
import type {
  TaskEvidencePhoto,
  TaskItemSubmission,
  TaskOccurrence,
  TaskOccurrenceItem,
} from '@/lib/types/taskChecklist'
import { cn } from '@/lib/utils'
import {
  OCCURRENCE_STATUS_LABELS,
  SCHEDULE_TYPE_LABELS,
  formatDateTime,
  opensCountdown,
  personName,
} from '../constants'
import ItemReview from './ItemReview'
import { HandoffDialog } from './HandoffDialog'
import { TaskStatusBadge } from './StatusBadge'

/** work = the assignee completes it; review = an admin looks at it (and can reopen a completed one). */
export type TaskDialogMode = 'work' | 'review'
/** drawer = the slide-over; pane = the permanent detail workspace of the My Tasks split view. */
export type TaskLayout = 'drawer' | 'pane'
/** `auto` works the task when it is mine (or shared) and reviews it otherwise: used when opened from a notification. */
type RequestedMode = TaskDialogMode | 'auto'

interface ItemState {
  done: boolean
  count: string
  remarks: string
  keptPhotos: TaskEvidencePhoto[]
  newPhotos: File[]
}

const initialState = (items: TaskOccurrenceItem[]): Record<string, ItemState> =>
  Object.fromEntries(
    items.map((item) => [
      item.id,
      {
        done: item.status === 'DONE',
        count: item.completedCount != null ? String(item.completedCount) : '',
        remarks: item.remarks ?? '',
        keptPhotos: item.attachments?.photos ?? [],
        newPhotos: [],
      },
    ]),
  )

const isChanged = (now: ItemState, was: ItemState) =>
  now.done !== was.done ||
  now.count !== was.count ||
  now.remarks !== was.remarks ||
  now.keptPhotos.length !== was.keptPhotos.length ||
  now.newPhotos.length > 0

const isImage = (photo: TaskEvidencePhoto) => (photo.contentType ?? '').startsWith('image/')

function Evidence({ photos }: { photos: TaskEvidencePhoto[] }) {
  if (photos.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {photos.map((photo) => (
        <a
          key={photo.url}
          href={photo.url}
          target="_blank"
          rel="noreferrer"
          className="flex size-14 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50 text-gray-400"
          title={photo.originalName ?? 'Evidence'}
        >
          {isImage(photo) ? (
            <img src={photo.url} alt={photo.originalName ?? 'Evidence'} className="size-full object-cover" />
          ) : (
            <FileText className="size-5" />
          )}
        </a>
      ))}
    </div>
  )
}

function TaskForm({
  occurrence,
  mode,
  layout,
  onClose,
  closeLabel,
}: {
  occurrence: TaskOccurrence
  mode: TaskDialogMode
  layout: TaskLayout
  onClose: () => void
  closeLabel?: string
}) {
  const pane = layout === 'pane'
  const accentText = pane ? 'text-[#7C3AED]' : 'text-[#4F46E5]'
  const accentHover = pane
    ? 'hover:border-[#7C3AED] hover:text-[#7C3AED]'
    : 'hover:border-[#4F46E5] hover:text-[#4F46E5]'
  const items = useMemo(() => occurrence.items ?? [], [occurrence.items])
  const [state, setState] = useState(() => initialState(items))
  // What the form started from: only what differs from it is saved, so a colleague's work is left alone
  const [base, setBase] = useState(() => initialState(items))
  const [remarks, setRemarks] = useState(occurrence.remarks ?? '')
  const submit = useSubmitTaskOccurrenceMutation()
  const reopen = useReopenTaskOccurrenceMutation()
  const handOff = useHandOffTaskMutation()
  const [handoffOpen, setHandoffOpen] = useState(false)

  // A task cannot be worked before its opening time: the server refuses it, so say so up front
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(timer)
  }, [])
  const opensIn = opensCountdown(occurrence.scheduledFor, now)
  const { user } = useAuth()
  const isDelegate =
    !!occurrence.handedOffToUserId &&
    (occurrence.handedOffToUserIds ?? [occurrence.handedOffToUserId]).includes(user?.id ?? '') &&
    occurrence.assigneeUserId !== user?.id
  // The server says what this viewer may do; an open shared task can be worked only by whoever still has it
  const canHandOff = !!occurrence.canHandOff
  const worker = occurrence.canWork !== false
  const handedOffToName = occurrence.handedOffTo ? personName(occurrence.handedOffTo) : null
  const editable =
    mode === 'work' && worker && !opensIn && ['PENDING', 'IN_PROGRESS', 'OVERDUE'].includes(occurrence.status)
  const patch = (id: string, change: Partial<ItemState>) =>
    setState((prev) => ({ ...prev, [id]: { ...prev[id]!, ...change } }))

  const mandatoryLeft = items.filter((i) => i.checklistItem?.isMandatory && !state[i.id]?.done).length

  const toSubmission = () => ({
    remarks: remarks.trim() === (occurrence.remarks ?? '') ? null : remarks.trim() || null,
    items: items
      .filter((item) => isChanged(state[item.id]!, base[item.id]!))
      .map<TaskItemSubmission>((item) => {
        const s = state[item.id]!
        const target = item.checklistItem?.targetCount
        return {
          id: item.id,
          status: s.done ? 'DONE' : 'PENDING',
          ...(target ? { completedCount: s.count === '' ? null : Number(s.count) } : {}),
          remarks: s.remarks.trim() || null,
          keepPhotoUrls: s.keptPhotos.map((p) => p.url),
          photos: s.newPhotos,
        }
      }),
  })

  // Something ticked or typed that Save progress would keep
  const unsaved =
    items.some((item) => isChanged(state[item.id]!, base[item.id]!)) || remarks.trim() !== (occurrence.remarks ?? '')

  const run = (finalize: boolean) =>
    submit.mutate(
      { id: occurrence.id, submission: toSubmission(), finalize },
      {
        onSuccess: (updated) => {
          if (finalize) return onClose()
          const fresh = initialState(updated.items ?? [])
          setBase(fresh)
          setState(fresh)
        },
      },
    )

  const reset = () => {
    setState(initialState(items))
    setBase(initialState(items))
    setRemarks(occurrence.remarks ?? '')
  }

  const done = items.filter((i) => state[i.id]?.done).length
  const pct = items.length > 0 ? Math.round((done / items.length) * 100) : occurrence.status === 'COMPLETED' ? 100 : 0
  const checklist = occurrence.checklist
  const Title = pane ? 'h2' : SheetTitle
  const Subtitle = pane ? 'p' : SheetDescription
  const readOnlyNote = opensIn
    ? "This task isn't open yet."
    : occurrence.status === 'AWAITING_APPROVAL'
      ? 'Submitted. Waiting for your reporting admin to approve it.'
      : occurrence.status === 'COMPLETED'
        ? 'This task is completed and archived in History.'
        : !worker && ['PENDING', 'IN_PROGRESS', 'OVERDUE'].includes(occurrence.status)
          ? handedOffToName
            ? `Handed off to ${handedOffToName}. You can view it but not work on it.`
            : 'You can view this task but not work on it.'
          : `This task is ${OCCURRENCE_STATUS_LABELS[occurrence.status].toLowerCase()} and can no longer be worked.`

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cn('border-b border-slate-200 px-5 py-4', pane ? 'bg-white sm:px-6' : 'bg-slate-50/70 pr-12')}>
        <div className="flex flex-wrap items-center gap-2">
          {occurrence.department && (
            <span
              className={cn(
                'rounded border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase',
                pane
                  ? 'border-violet-200 bg-violet-50 text-[#7C3AED]'
                  : 'border-indigo-200 bg-indigo-50 text-[#4F46E5]',
              )}
            >
              {occurrence.department.name}
            </span>
          )}
          <TaskStatusBadge status={occurrence.status} late={occurrence.completedOnTime} />
          {occurrence.completedAt && (
            <span className="text-[11px] text-slate-500">Done {formatDateTime(occurrence.completedAt)}</span>
          )}
        </div>
        <div className="mt-2 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <Title className="text-base font-bold text-[#0F172A]">{checklist?.title ?? 'Task'}</Title>
            <Subtitle className="mt-0.5 text-xs text-slate-500">
              {[
                occurrence.assignee
                  ? `Assigned to ${personName(occurrence.assignee)}`
                  : `Assigned to ${occurrence.sharedWith?.join(', ') || 'a shared group'}`,
                checklist ? SCHEDULE_TYPE_LABELS[checklist.scheduleType] : null,
                `${formatDateTime(occurrence.scheduledFor)} – ${formatDateTime(occurrence.dueAt)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Subtitle>
          </div>
          {pane && items.length > 0 && (
            <div className="w-36 shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-xs font-bold text-slate-700 tabular-nums">
                {done}/{items.length} <span className="font-medium text-slate-500">items verified</span>
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                <div
                  className={cn('h-full rounded-full transition-all', pct === 100 ? 'bg-[#10B981]' : 'bg-[#7C3AED]')}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:px-6">
        {occurrence.handedOffToUserId && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-xs text-violet-900"
          >
            <UserRoundPlus className="size-4 shrink-0 text-[#7C3AED]" />
            <span className="min-w-0 flex-1">
              {isDelegate ? (
                <>
                  <strong>{occurrence.assignee ? personName(occurrence.assignee) : 'Your admin'}</strong> handed this
                  task off to you
                </>
              ) : (
                <>
                  Handed off to <strong>{handedOffToName ?? 'a colleague'}</strong>
                  {occurrence.assignee ? ` · assigned to ${personName(occurrence.assignee)}` : ''}
                </>
              )}
              {occurrence.handedOffAt ? ` · ${formatDateTime(occurrence.handedOffAt)}` : ''}
            </span>
            {canHandOff && (
              <button
                type="button"
                disabled={handOff.isPending}
                onClick={() => handOff.mutate({ id: occurrence.id, userId: null })}
                className="rounded-lg border border-violet-300 bg-white px-2.5 py-1 font-semibold text-[#7C3AED] transition hover:bg-violet-100 disabled:opacity-60"
              >
                Take back
              </button>
            )}
          </div>
        )}

        <div>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <dt className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">Starts</dt>
              <dd className="mt-0.5 font-semibold text-slate-800">{formatDateTime(occurrence.scheduledFor)}</dd>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <dt className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">Ends (due)</dt>
              <dd className="mt-0.5 font-semibold text-slate-800">{formatDateTime(occurrence.dueAt)}</dd>
            </div>
          </dl>
          {opensIn && occurrence.status !== 'CANCELLED' && (
            <p
              role="status"
              className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800"
            >
              {opensIn} ({formatDateTime(occurrence.scheduledFor)}). You can tick items and complete it from then.
            </p>
          )}
        </div>

        <div>
          <p className="mb-2 flex items-center justify-between text-xs font-bold tracking-wider text-slate-700 uppercase">
            Checklist verification
            {pane && items.length > 0 && (
              <span className="text-[11px] font-semibold tracking-normal text-slate-500 normal-case">
                {done === items.length ? 'All items verified' : `${items.length - done} remaining`}
              </span>
            )}
          </p>
          <ul className="space-y-2">
            {items.map((item) => {
              const def = item.checklistItem
              const s = state[item.id]!
              const target = def?.targetCount
              const locked = !editable || item.approvalStatus === 'APPROVED'
              return (
                <li
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-2.5 transition hover:bg-slate-50/60"
                >
                  <label className="flex items-start gap-2.5">
                    <Checkbox
                      checked={s.done}
                      disabled={locked}
                      onCheckedChange={(checked) => patch(item.id, { done: checked === true })}
                      className="mt-0.5"
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          'block text-xs font-medium',
                          s.done ? 'text-slate-400 line-through' : 'text-slate-800',
                        )}
                      >
                        {def?.title}
                        {def?.isMandatory === false && (
                          <span className="ml-2 text-[10px] font-normal text-slate-400 no-underline">optional</span>
                        )}
                      </span>
                      {def?.description && (
                        <span className="mt-0.5 block text-[11px] text-slate-500">{def.description}</span>
                      )}
                      {def?.requiresEvidence && (
                        <span
                          className={cn('mt-1 inline-flex items-center gap-1 text-[11px] font-semibold', accentText)}
                        >
                          <Camera className="size-3" /> Photo needed
                        </span>
                      )}
                      {item.status === 'DONE' && item.completedByUser && (
                        <span className="mt-1 block text-[11px] font-semibold text-emerald-700">
                          Completed by {personName(item.completedByUser)} · {formatDateTime(item.completedAt)}
                        </span>
                      )}
                    </span>
                  </label>

                  {target ? (
                    <div className="mt-2.5 flex items-center gap-2 pl-7 text-xs text-slate-600">
                      <Input
                        type="number"
                        min={0}
                        max={target}
                        inputMode="numeric"
                        value={s.count}
                        disabled={locked}
                        onChange={(e) => patch(item.id, { count: e.target.value })}
                        className="h-8 w-24"
                        aria-label={`${def?.unitLabel ?? 'Count'} covered`}
                      />
                      <span>
                        of {target} {def?.unitLabel ?? ''} covered
                      </span>
                    </div>
                  ) : null}

                  {(!locked || s.remarks || s.keptPhotos.length > 0) && (
                    <div className="mt-2.5 space-y-2 pl-7">
                      {!locked ? (
                        <Input
                          value={s.remarks}
                          onChange={(e) => patch(item.id, { remarks: e.target.value })}
                          placeholder="Remarks (optional)"
                          className="h-8"
                        />
                      ) : (
                        s.remarks && <p className="text-xs text-slate-600">{s.remarks}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <Evidence photos={s.keptPhotos} />
                        {!locked &&
                          s.keptPhotos.map((photo) => (
                            <button
                              key={photo.url}
                              type="button"
                              className="-ml-1 text-slate-400 hover:text-rose-600"
                              aria-label="Remove photo"
                              onClick={() =>
                                patch(item.id, { keptPhotos: s.keptPhotos.filter((p) => p.url !== photo.url) })
                              }
                            >
                              <X className="size-3.5" />
                            </button>
                          ))}
                      </div>
                      {!locked && (
                        <label
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition',
                            accentHover,
                          )}
                        >
                          <Camera className="size-3.5" />
                          {s.newPhotos.length ? `${s.newPhotos.length} new file(s)` : 'Add photo evidence'}
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            multiple
                            className="hidden"
                            onChange={(e) =>
                              patch(item.id, { newPhotos: [...s.newPhotos, ...Array.from(e.target.files ?? [])] })
                            }
                          />
                        </label>
                      )}
                    </div>
                  )}
                  <ItemReview occurrenceId={occurrence.id} item={item} />
                </li>
              )
            })}
          </ul>
        </div>

        <div>
          <label
            className="mb-1.5 block text-xs font-bold tracking-wider text-slate-700 uppercase"
            htmlFor="task-remarks"
          >
            Remarks / field notes
          </label>
          {editable ? (
            <Textarea
              id="task-remarks"
              rows={3}
              value={remarks}
              placeholder="Add observations, items skipped, or escalation notes…"
              onChange={(e) => setRemarks(e.target.value)}
            />
          ) : (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
              {remarks || '—'}
            </p>
          )}
        </div>

        {occurrence.logs && occurrence.logs.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 text-xs">
            <h4 className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-slate-700 uppercase">
              <History className="size-3.5" /> Activity log
            </h4>
            <ol className="space-y-1.5 text-slate-600">
              {occurrence.logs.map((log) => (
                <li key={log.id} className="flex items-start gap-2">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#10B981]" aria-hidden />
                  <span>
                    <span className="font-semibold text-slate-800">
                      {log.action.replaceAll('_', ' ').toLowerCase()}
                    </span>
                    {log.toStatus ? ` → ${log.toStatus.toLowerCase().replaceAll('_', ' ')}` : ''} ·{' '}
                    {formatDateTime(log.createdAt)}
                    {log.performedBy ? ` · ${personName(log.performedBy)}` : ' · system'}
                    {log.note ? ` — ${log.note}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
        {pane ? (
          editable ? (
            <button
              type="button"
              disabled={submit.isPending}
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <RotateCcw className="size-3.5" /> Reset
            </button>
          ) : (
            <p className="mr-auto text-xs font-medium text-slate-500">{readOnlyNote}</p>
          )
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {editable ? 'Cancel' : 'Close'}
          </button>
        )}
        {pane && !editable && closeLabel && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#0F172A] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
          >
            {closeLabel}
          </button>
        )}
        {canHandOff && (
          <button
            type="button"
            onClick={() => setHandoffOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <UserRoundPlus className="size-3.5" /> {occurrence.handedOffToUserId ? 'Hand off to more' : 'Hand off'}
          </button>
        )}
        {occurrence.canReopen && (
          <button
            type="button"
            disabled={reopen.isPending}
            onClick={() => reopen.mutate({ id: occurrence.id }, { onSuccess: onClose })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RotateCcw className="size-3.5" /> Reopen
          </button>
        )}
        {editable && (
          <>
            <button
              type="button"
              disabled={submit.isPending}
              onClick={() => run(false)}
              className={cn(
                'rounded-xl border px-4 py-2.5 text-xs font-semibold transition disabled:opacity-60',
                unsaved
                  ? 'border-amber-200 bg-amber-50 text-[#D97706] shadow-sm hover:bg-amber-100'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50',
                pane && 'ml-auto',
              )}
            >
              Save progress
            </button>
            <button
              type="button"
              disabled={submit.isPending || mandatoryLeft > 0 || done === 0}
              onClick={() => run(true)}
              className={cn(
                'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition disabled:opacity-60',
                pane ? 'min-w-36' : 'flex-1',
                mandatoryLeft > 0
                  ? 'bg-slate-200 text-slate-500'
                  : pane
                    ? 'bg-[#10B981] text-white hover:bg-emerald-600'
                    : 'bg-[#0F172A] text-white hover:bg-slate-800',
              )}
            >
              {submit.isPending && <Loader2 className="size-3.5 animate-spin" />}
              {mandatoryLeft > 0 ? `${mandatoryLeft} item(s) left` : pane ? 'Complete Task' : 'Complete task'}
            </button>
          </>
        )}
      </div>
      <HandoffDialog occurrence={occurrence} open={handoffOpen} onClose={() => setHandoffOpen(false)} />
    </div>
  )
}

/** Loads one task and shows it as the working form. Used by the drawer and by the My Tasks detail pane. */
export function TaskDetail({
  id,
  mode,
  layout,
  onClose,
  closeLabel,
}: {
  id: string
  mode: RequestedMode
  layout: TaskLayout
  onClose: () => void
  closeLabel?: string
}) {
  const { data, isLoading, isError } = useTaskOccurrenceQuery(id)
  const resolved: TaskDialogMode = mode !== 'auto' ? mode : data?.canWork ? 'work' : 'review'
  return (
    <>
      {!data && layout === 'drawer' && <SheetTitle className="sr-only">Task</SheetTitle>}
      {isLoading && (
        <div className="p-5">
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      )}
      {/* A failed refresh keeps showing what was loaded */}
      {isError && !data && <p className="py-8 text-center text-sm text-rose-600">This task could not be loaded.</p>}
      {data && (
        <TaskForm
          key={`${data.id}:${data.status}:${data.items?.map((i) => `${i.status}${i.approvalStatus}`).join()}`}
          occurrence={data}
          mode={resolved}
          layout={layout}
          onClose={onClose}
          {...(closeLabel ? { closeLabel } : {})}
        />
      )}
    </>
  )
}

export function TaskDialog({ id, mode, onClose }: { id: string | null; mode: RequestedMode; onClose: () => void }) {
  return (
    <Sheet open={!!id} onOpenChange={(open) => !open && onClose()}>
      <SheetContent showCloseButton className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {id && <TaskDetail id={id} mode={mode} layout="drawer" onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}
