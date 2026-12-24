import { ArrowDown, ArrowUp, CalendarClock, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { useDepartmentsQuery } from '@/hooks/react-query/rbac'
import {
  useCreateTaskChecklistMutation,
  useTaskScopeQuery,
  useUpdateTaskChecklistMutation,
} from '@/hooks/react-query/taskChecklist'
import { useLocationContext } from '@/hooks/useLocation'
import { validateTaskChecklistForm, type ChecklistErrors } from '@/lib/validations/taskChecklist'
import type {
  TaskAssignmentInput,
  TaskChecklist,
  TaskChecklistInput,
  TaskChecklistItemInput,
  TaskScheduleConfig,
  TaskScheduleType,
} from '@/lib/types/taskChecklist'
import { cn } from '@/lib/utils'
import { MONTHS, SCHEDULE_TYPE_LABELS, WEEKDAYS, defaultTimesFrom, describeSchedule, istNow } from '../constants'
import { AssignmentsSection } from './AssignmentsSection'

/** Starting config for a schedule type. For a checklist that starts today the times begin at the next valid minute. */
function defaultConfig(type: TaskScheduleType, nowHHmm: string, startsToday: boolean): TaskScheduleConfig {
  const { opens, due } = startsToday ? defaultTimesFrom(nowHHmm) : { opens: '06:00', due: '18:00' }
  const slot = { time: opens, dueTime: due }
  switch (type) {
    case 'ONCE':
    case 'DAILY':
      return slot
    case 'MULTIPLE_DAILY':
      return { times: startsToday ? [opens] : ['06:00', '14:00'], dueAfterMinutes: 120 }
    case 'WEEKLY':
      return { daysOfWeek: [1], time: '09:00', dueTime: '18:00', windowDays: 1 }
    case 'MONTHLY':
      return { dayOfMonth: 1, time: '09:00', dueTime: '18:00', windowDays: 7 }
    case 'QUARTERLY':
      return { dayOfMonth: 1, monthInQuarter: 1, time: '09:00', dueTime: '18:00', windowDays: 14 }
    case 'YEARLY':
      return { month: 1, dayOfMonth: 1, time: '09:00', dueTime: '18:00', windowDays: 30 }
  }
}

const TITLE_MAX = 200
const DESCRIPTION_MAX = 5000

const blankItem = (): TaskChecklistItemInput => ({
  title: '',
  description: null,
  isMandatory: true,
  requiresEvidence: false,
  targetCount: null,
  unitLabel: null,
})

// ── Layout pieces ─────────────────────────────────────────────────────────────

/** A labelled field: required star, hint, and its own error (the form scrolls to the first one). */
function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children,
}: {
  label: string
  htmlFor?: string
  required?: boolean
  hint?: ReactNode
  error?: string | undefined
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className} data-invalid={error ? 'true' : undefined}>
      <label htmlFor={htmlFor} className="mb-1 block text-xs font-semibold text-gray-700">
        {label}
        {required && (
          <span className="ml-0.5 font-bold text-rose-500" aria-hidden>
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1 text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-gray-500">{hint}</p>
      ) : null}
    </div>
  )
}

function Section({
  step,
  title,
  description,
  children,
}: {
  step: number
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs sm:p-5">
      <header className="mb-4 flex items-start gap-3">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#005390] text-xs font-bold text-white">
          {step}
        </span>
        <div>
          <h3 className="text-sm font-bold text-gray-900">{title}</h3>
          {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
        </div>
      </header>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

function CheckRow({
  id,
  checked,
  onChange,
  children,
  className = '',
}: {
  id: string
  checked: boolean
  onChange: (next: boolean) => void
  children: ReactNode
  className?: string
}) {
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <Checkbox id={id} checked={checked} onCheckedChange={(c) => onChange(c === true)} />
      <label htmlFor={id}>{children}</label>
    </span>
  )
}

// ── Schedule ──────────────────────────────────────────────────────────────────

const numberOrUndefined = (value: string) => (value === '' ? undefined : Number(value))

function ScheduleFields({
  type,
  config,
  onChange,
  errors,
  minTime,
}: {
  type: TaskScheduleType
  config: TaskScheduleConfig
  onChange: (next: TaskScheduleConfig) => void
  errors: ChecklistErrors
  /** The earliest time that can be chosen (HH:mm, IST): set while the checklist starts today. */
  minTime?: string | undefined
}) {
  const patch = (change: Partial<TaskScheduleConfig>) => onChange({ ...config, ...change })
  const err = (key: string) => errors[`scheduleConfig.${key}`]

  const timeField = (key: 'time' | 'dueTime', label: string, hint: string) => (
    <Field label={label} htmlFor={`tc-${key}`} error={err(key)} hint={hint}>
      <Input
        id={`tc-${key}`}
        type="time"
        {...(minTime ? { min: minTime } : {})}
        value={config[key] ?? ''}
        aria-invalid={!!err(key)}
        onChange={(e) => patch({ [key]: e.target.value || undefined })}
      />
    </Field>
  )
  const windowField = (placeholder: string) => (
    <Field
      label="Days allowed to finish"
      htmlFor="tc-window"
      error={err('windowDays')}
      hint="Counting the first day. The deadline above applies on the last day."
    >
      <Input
        id="tc-window"
        type="number"
        min={1}
        max={366}
        step={1}
        inputMode="numeric"
        placeholder={placeholder}
        value={config.windowDays ?? ''}
        aria-invalid={!!err('windowDays')}
        onChange={(e) => patch({ windowDays: numberOrUndefined(e.target.value) })}
      />
    </Field>
  )
  const dayOfMonth = (
    <Field label="Day of month" htmlFor="tc-dom" required>
      <NativeSelect
        id="tc-dom"
        className="w-full"
        value={String(config.dayOfMonth ?? 1)}
        onChange={(e) => patch({ dayOfMonth: e.target.value === 'LAST' ? 'LAST' : Number(e.target.value) })}
      >
        {Array.from({ length: 31 }, (_, i) => (
          <NativeSelectOption key={i + 1} value={String(i + 1)}>
            {i + 1}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value="LAST">Last day</NativeSelectOption>
      </NativeSelect>
    </Field>
  )
  const times = (
    <div className="grid gap-4 sm:grid-cols-2">
      {timeField('time', 'Opens at', 'Empty: start of the day')}
      {timeField('dueTime', 'Due by', 'Empty: end of the day')}
    </div>
  )

  switch (type) {
    case 'ONCE':
    case 'DAILY':
      return times
    case 'MULTIPLE_DAILY': {
      const list = config.times ?? []
      return (
        <div className="space-y-4">
          <Field label="Times of day" required error={err('times')}>
            <div className="flex flex-wrap items-center gap-2">
              {list.map((t, i) => (
                <span key={i} className="inline-flex items-center gap-1">
                  <Input
                    type="time"
                    {...(minTime ? { min: minTime } : {})}
                    value={t}
                    className="w-32"
                    aria-label={`Time ${i + 1}`}
                    aria-invalid={!!err('times')}
                    onChange={(e) => patch({ times: list.map((x, j) => (j === i ? e.target.value : x)) })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove time"
                    onClick={() => patch({ times: list.filter((_, j) => j !== i) })}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </span>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => patch({ times: [...list, '12:00'] })}>
                <Plus className="size-4" /> Add time
              </Button>
            </div>
          </Field>
          <Field
            label="Complete within (minutes)"
            htmlFor="tc-after"
            className="max-w-56"
            error={err('dueAfterMinutes')}
            hint="From each time. A slot closes when the next one opens."
          >
            <Input
              id="tc-after"
              type="number"
              min={1}
              max={1440}
              step={1}
              inputMode="numeric"
              placeholder="60"
              value={config.dueAfterMinutes ?? ''}
              aria-invalid={!!err('dueAfterMinutes')}
              onChange={(e) => patch({ dueAfterMinutes: numberOrUndefined(e.target.value) })}
            />
          </Field>
        </div>
      )
    }
    case 'WEEKLY':
      return (
        <div className="space-y-4">
          <Field label="Days of the week" required error={err('daysOfWeek')}>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d) => {
                const on = config.daysOfWeek?.includes(d.value) ?? false
                return (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      patch({
                        daysOfWeek: on
                          ? (config.daysOfWeek ?? []).filter((x) => x !== d.value)
                          : [...(config.daysOfWeek ?? []), d.value],
                      })
                    }
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-xs font-semibold transition',
                      on
                        ? 'border-[#005390] bg-[#005390] text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50',
                    )}
                  >
                    {d.label}
                  </button>
                )
              })}
            </div>
          </Field>
          {times}
          <div className="max-w-56">{windowField('1')}</div>
        </div>
      )
    case 'MONTHLY':
      return (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">{dayOfMonth}</div>
          {times}
          <div className="max-w-56">{windowField('7')}</div>
        </div>
      )
    case 'QUARTERLY':
      return (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Month of each quarter" htmlFor="tc-miq" required>
              <NativeSelect
                id="tc-miq"
                className="w-full"
                value={String(config.monthInQuarter ?? 1)}
                onChange={(e) => patch({ monthInQuarter: Number(e.target.value) })}
              >
                <NativeSelectOption value="1">First (Jan, Apr, Jul, Oct)</NativeSelectOption>
                <NativeSelectOption value="2">Second (Feb, May, Aug, Nov)</NativeSelectOption>
                <NativeSelectOption value="3">Third (Mar, Jun, Sep, Dec)</NativeSelectOption>
              </NativeSelect>
            </Field>
            {dayOfMonth}
          </div>
          {times}
          <div className="max-w-56">{windowField('14')}</div>
        </div>
      )
    case 'YEARLY':
      return (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Month" htmlFor="tc-month" required>
              <NativeSelect
                id="tc-month"
                className="w-full"
                value={String(config.month ?? 1)}
                onChange={(e) => patch({ month: Number(e.target.value) })}
              >
                {MONTHS.map((m, i) => (
                  <NativeSelectOption key={m} value={String(i + 1)}>
                    {m}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            {dayOfMonth}
          </div>
          {times}
          <div className="max-w-56">{windowField('30')}</div>
        </div>
      )
  }
}

// ── Items ─────────────────────────────────────────────────────────────────────

function ItemsEditor({
  items,
  onChange,
  errors,
}: {
  items: TaskChecklistItemInput[]
  onChange: (next: TaskChecklistItemInput[]) => void
  errors: ChecklistErrors
}) {
  const set = (index: number, change: Partial<TaskChecklistItemInput>) =>
    onChange(items.map((item, i) => (i === index ? { ...item, ...change } : item)))
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return
    const next = [...items]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved!)
    onChange(next)
  }
  return (
    <div className="space-y-3">
      {errors.items && (
        <p role="alert" data-invalid="true" className="text-xs font-medium text-rose-600">
          {errors.items}
        </p>
      )}
      {items.map((item, index) => {
        const titleError = errors[`items.${index}.title`]
        const invalid = !!titleError
        return (
          <div
            key={item.id ?? index}
            data-invalid={invalid ? 'true' : undefined}
            className={cn(
              'space-y-3 rounded-xl border bg-gray-50/60 p-3',
              invalid ? 'border-rose-300' : 'border-gray-200',
            )}
          >
            <div className="flex items-start gap-2">
              <span className="mt-2 w-5 shrink-0 text-center text-xs font-bold text-gray-400">{index + 1}</span>
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <Input
                    aria-label={`Item ${index + 1} title`}
                    placeholder="e.g. Mop all corridors"
                    maxLength={300}
                    value={item.title}
                    aria-invalid={!!titleError}
                    onChange={(e) => set(index, { title: e.target.value })}
                  />
                  {titleError && <p className="mt-1 text-xs font-medium text-rose-600">{titleError}</p>}
                </div>
                <Input
                  aria-label={`Item ${index + 1} instructions`}
                  placeholder="Instructions (optional)"
                  maxLength={2000}
                  value={item.description ?? ''}
                  onChange={(e) => set(index, { description: e.target.value || null })}
                />
                <div className="flex flex-wrap items-start gap-x-5 gap-y-2 text-xs text-gray-700">
                  <CheckRow
                    id={`tc-req-${index}`}
                    className="pt-2"
                    checked={item.isMandatory}
                    onChange={(v) => set(index, { isMandatory: v })}
                  >
                    Required
                  </CheckRow>
                  <CheckRow
                    id={`tc-ev-${index}`}
                    className="pt-2"
                    checked={item.requiresEvidence}
                    onChange={(v) => set(index, { requiresEvidence: v })}
                  >
                    Photo evidence
                  </CheckRow>
                </div>
              </div>
              <div className="flex shrink-0 flex-col">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Move up"
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Move down"
                  disabled={index === items.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Remove item"
                  disabled={items.length === 1}
                  onClick={() => onChange(items.filter((_, i) => i !== index))}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          </div>
        )
      })}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, blankItem()])}>
        <Plus className="size-4" /> Add item
      </Button>
    </div>
  )
}

// ── The form ──────────────────────────────────────────────────────────────────

function ChecklistForm({ checklist, onClose }: { checklist: TaskChecklist | null; onClose: () => void }) {
  const editing = !!checklist
  const { selectedLocationId, selectedLocationName, accessibleLocations } = useLocationContext()
  const { data: allDepartments = [] } = useDepartmentsQuery()
  const { data: scope } = useTaskScopeQuery()
  // A department admin works with their own department only; a Super Admin with any
  const restricted = !!scope && !scope.all
  const departments = restricted ? scope.departments : allDepartments
  const create = useCreateTaskChecklistMutation()
  const update = useUpdateTaskChecklistMutation()
  const bodyRef = useRef<HTMLDivElement>(null)

  // The date and time now in India (IST): nothing can be scheduled before it
  const [clock, setClock] = useState(() => {
    const { ymd, hhmm } = istNow()
    return { today: ymd, nowHHmm: hhmm }
  })
  useEffect(() => {
    // Keep "now" current while the form is open, so a time that has just passed is flagged
    const timer = setInterval(() => {
      const { ymd, hhmm } = istNow()
      setClock((prev) => (prev.nowHHmm === hhmm && prev.today === ymd ? prev : { today: ymd, nowHHmm: hhmm }))
    }, 20_000)
    return () => clearInterval(timer)
  }, [])

  const [title, setTitle] = useState(checklist?.title ?? '')
  const [description, setDescription] = useState(checklist?.description ?? '')
  const [pickedDepartmentId, setDepartmentId] = useState(checklist?.departmentId ?? '')
  const departmentId = pickedDepartmentId || (restricted && departments.length === 1 ? departments[0]!.id : '')
  const [scheduleType, setScheduleType] = useState<TaskScheduleType>(checklist?.scheduleType ?? 'DAILY')
  const [config, setConfig] = useState<TaskScheduleConfig>(
    () => checklist?.scheduleConfig ?? defaultConfig('DAILY', clock.nowHHmm, true),
  )
  const [startDate, setStartDate] = useState(checklist?.startDate?.slice(0, 10) ?? clock.today)
  const [endDate, setEndDate] = useState(checklist?.endDate?.slice(0, 10) ?? '')
  const [reminder, setReminder] = useState(String(checklist?.reminderMinutesBefore ?? 60))
  const [publish, setPublish] = useState(checklist ? checklist.status !== 'DRAFT' : true)
  const [items, setItems] = useState<TaskChecklistItemInput[]>(
    checklist?.items?.length
      ? checklist.items.map((i) => ({
          id: i.id,
          title: i.title,
          description: i.description,
          isMandatory: i.isMandatory,
          requiresEvidence: i.requiresEvidence,
          targetCount: i.targetCount,
          unitLabel: i.unitLabel,
        }))
      : [blankItem()],
  )
  const [assignments, setAssignments] = useState<TaskAssignmentInput[]>([])
  const [extraLocations, setExtraLocations] = useState<string[]>([])
  const [submitted, setSubmitted] = useState(false)

  const otherLocations = useMemo(
    () => (restricted ? [] : accessibleLocations.filter((l) => l.id && l.id !== selectedLocationId)),
    [accessibleLocations, selectedLocationId, restricted],
  )

  const values = {
    title: title.trim(),
    description: description.trim() || null,
    departmentId: departmentId || null,
    scheduleType,
    scheduleConfig: config,
    startDate,
    endDate: scheduleType === 'ONCE' ? null : endDate || null,
    reminderMinutesBefore: reminder.trim() === '' ? Number.NaN : Number(reminder),
    status: publish ? ('ACTIVE' as const) : ('DRAFT' as const),
    items,
    assignments: editing ? [] : assignments,
    ...(!editing && extraLocations.length && selectedLocationId
      ? { locationIds: [selectedLocationId, ...extraLocations] }
      : {}),
  }
  const result = validateTaskChecklistForm(values, { isNew: !editing, ...clock })
  // Errors show after the first Save attempt, then follow the edits live
  // Times in the past are flagged as you pick them; everything else after the first Save attempt
  const LIVE = ['scheduleConfig.time', 'scheduleConfig.dueTime', 'scheduleConfig.times']
  const needsDepartment = restricted && !departmentId
  const errors: ChecklistErrors = {
    ...(submitted
      ? result.errors
      : Object.fromEntries(Object.entries(result.errors).filter(([key]) => LIVE.includes(key)))),
    ...(submitted && needsDepartment ? { departmentId: 'Choose the department this checklist belongs to' } : {}),
  }
  const errorCount = Object.keys(errors).length

  const changeType = (next: TaskScheduleType) => {
    setScheduleType(next)
    setConfig(defaultConfig(next, clock.nowHHmm, !editing && startDate === clock.today))
  }

  const submit = () => {
    setSubmitted(true)
    if (!result.data || needsDepartment) {
      // Wait for the errors to render, then bring the first one into view
      requestAnimationFrame(() => {
        const first = bodyRef.current?.querySelector<HTMLElement>('[data-invalid="true"]')
        first?.scrollIntoView({ block: 'center', behavior: 'smooth' })
        first?.querySelector<HTMLElement>('input, select, textarea, button')?.focus({ preventScroll: true })
      })
      return
    }
    const input = result.data as TaskChecklistInput
    if (editing && checklist) {
      const rest = { ...input }
      delete rest.assignments
      delete rest.locationIds
      update.mutate({ id: checklist.id, input: rest }, { onSuccess: onClose })
    } else {
      create.mutate(input, { onSuccess: onClose })
    }
  }

  const busy = create.isPending || update.isPending

  return (
    <>
      <div ref={bodyRef} className="flex-1 space-y-4 overflow-y-auto bg-slate-50 px-4 py-4 sm:px-6">
        <Section step={1} title="Details">
          <Field label="Title" htmlFor="tc-title" required error={errors.title} hint={`${title.length}/${TITLE_MAX}`}>
            <Input
              id="tc-title"
              value={title}
              maxLength={TITLE_MAX}
              placeholder="e.g. Housekeeping daily round"
              aria-invalid={!!errors.title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field
            label="Department"
            htmlFor="tc-dept"
            error={errors.departmentId}
            required={restricted}
            hint={
              restricted
                ? 'You can create checklists for your own department only.'
                : 'Used for reports and to decide which department admin manages this checklist.'
            }
          >
            <NativeSelect
              id="tc-dept"
              className="w-full sm:max-w-sm"
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value)
              }}
            >
              <NativeSelectOption value="">
                {restricted ? 'Choose a department' : 'Not tied to one department'}
              </NativeSelectOption>
              {departments.map((d) => (
                <NativeSelectOption key={d.id} value={d.id}>
                  {d.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Description" htmlFor="tc-desc" error={errors.description}>
            <Textarea
              id="tc-desc"
              rows={2}
              value={description}
              maxLength={DESCRIPTION_MAX}
              placeholder="What this checklist is for (optional)"
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </Section>

        <Section step={2} title="Schedule" description="When it comes due, and for how long it runs.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="How often" htmlFor="tc-type" required>
              <NativeSelect
                id="tc-type"
                className="w-full"
                value={scheduleType}
                onChange={(e) => changeType(e.target.value as TaskScheduleType)}
              >
                {(Object.keys(SCHEDULE_TYPE_LABELS) as TaskScheduleType[]).map((t) => (
                  <NativeSelectOption key={t} value={t}>
                    {SCHEDULE_TYPE_LABELS[t]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field
              label="Remind before due (minutes)"
              htmlFor="tc-reminder"
              required
              error={errors.reminderMinutesBefore}
              hint="0 for no reminder"
            >
              <Input
                id="tc-reminder"
                type="number"
                min={0}
                max={1440}
                step={1}
                inputMode="numeric"
                value={reminder}
                aria-invalid={!!errors.reminderMinutesBefore}
                onChange={(e) => setReminder(e.target.value)}
              />
            </Field>
          </div>

          <ScheduleFields
            type={scheduleType}
            config={config}
            onChange={setConfig}
            errors={errors}
            minTime={
              !editing &&
              startDate === clock.today &&
              (scheduleType === 'ONCE' || scheduleType === 'DAILY' || scheduleType === 'MULTIPLE_DAILY')
                ? clock.nowHHmm
                : undefined
            }
          />

          <div className={cn('grid gap-4', scheduleType === 'ONCE' ? 'sm:grid-cols-2' : 'sm:grid-cols-2')}>
            <Field
              label={scheduleType === 'ONCE' ? 'Date' : 'Starts on'}
              htmlFor="tc-start"
              required
              error={errors.startDate}
              className={errors.startDate ? '[&_button]:border-rose-400' : ''}
            >
              <Input
                id="tc-start"
                type="date"
                required
                value={startDate}
                {...(!editing ? { min: clock.today } : {})}
                {...(endDate && scheduleType !== 'ONCE' ? { max: endDate } : {})}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </Field>
            {scheduleType !== 'ONCE' && (
              <Field
                label="Ends on (optional)"
                htmlFor="tc-end"
                error={errors.endDate}
                hint="Leave empty to keep running"
                className={errors.endDate ? '[&_button]:border-rose-400' : ''}
              >
                <Input
                  id="tc-end"
                  type="date"
                  value={endDate}
                  min={startDate || clock.today}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </Field>
            )}
          </div>

          <p className="flex items-center gap-2 rounded-xl bg-[#005390]/5 px-3 py-2 text-xs font-medium text-[#005390]">
            <CalendarClock className="size-4 shrink-0" />
            {describeSchedule(scheduleType, config, startDate)}
            {scheduleType !== 'ONCE' && startDate ? `, from ${startDate.split('-').reverse().join('-')}` : ''}
            {scheduleType !== 'ONCE' && endDate ? ` until ${endDate.split('-').reverse().join('-')}` : ''}
          </p>
        </Section>

        <Section
          step={3}
          title="Items"
          description="The steps staff complete, in order. Mark an item required, or ask for a photo as evidence."
        >
          <ItemsEditor items={items} onChange={setItems} errors={errors} />
        </Section>

        {!editing && (
          <Section step={4} title="Assign to" description="Who receives this checklist and is notified.">
            <div data-invalid={errors.assignments ? 'true' : undefined}>
              <AssignmentsSection
                key={departmentId}
                defaultDepartmentId={departmentId || null}
                lockedDepartmentId={restricted ? departmentId || null : null}
                value={assignments}
                onChange={setAssignments}
              />
              {errors.assignments && (
                <p role="alert" className="mt-2 text-xs font-medium text-rose-600">
                  {errors.assignments}
                </p>
              )}
            </div>

            {otherLocations.length > 0 && (
              <div className="space-y-2 border-t border-gray-100 pt-4">
                <h4 className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Other properties</h4>
                <p className="text-xs text-gray-500">
                  Created at {selectedLocationName ?? 'this property'}. Tick others to create the same checklist there
                  too; assignees are matched by department, admin or team at each property.
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {otherLocations.map((l) => (
                    <CheckRow
                      key={l.id}
                      id={`tc-loc-${l.id}`}
                      className="text-sm text-gray-700"
                      checked={extraLocations.includes(l.id)}
                      onChange={(on) =>
                        setExtraLocations((prev) => (on ? [...prev, l.id] : prev.filter((x) => x !== l.id)))
                      }
                    >
                      {l.property_name}
                    </CheckRow>
                  ))}
                </div>
              </div>
            )}
          </Section>
        )}
      </div>

      <footer className="shrink-0 space-y-3 border-t border-gray-200 bg-white px-4 py-3 sm:px-6">
        {submitted && errorCount > 0 && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {errorCount === 1 ? 'One field needs attention.' : `${errorCount} fields need attention.`} Fix the
            highlighted fields to continue.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CheckRow
            id="tc-publish"
            className="text-sm font-medium text-gray-800"
            checked={publish}
            onChange={setPublish}
          >
            Publish now
            <span className="ml-1 text-xs font-normal text-gray-500">(notify assignees and start tasks)</span>
          </CheckRow>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={submit}>
              {editing ? 'Save changes' : publish ? 'Create & publish' : 'Save draft'}
            </Button>
          </div>
        </div>
      </footer>
    </>
  )
}

export function ChecklistFormDialog({
  open,
  checklist,
  onClose,
}: {
  open: boolean
  checklist: TaskChecklist | null
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-4 sm:px-6">
          <DialogTitle>{checklist ? 'Edit checklist' : 'New checklist'}</DialogTitle>
          <DialogDescription>
            {checklist
              ? 'Changes apply to tasks generated from now on. Use Assign to add people.'
              : 'Fill in the details, set the schedule and items, then choose who it goes to.'}
          </DialogDescription>
        </DialogHeader>
        {open && <ChecklistForm key={checklist?.id ?? 'new'} checklist={checklist} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
