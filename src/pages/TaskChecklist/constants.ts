import type {
  TaskAssignment,
  TaskChecklistStatus,
  TaskOccurrenceStatus,
  TaskPerson,
  TaskScheduleConfig,
  TaskScheduleType,
} from '@/lib/types/taskChecklist'

export const SCHEDULE_TYPE_LABELS: Record<TaskScheduleType, string> = {
  ONCE: 'Once',
  MULTIPLE_DAILY: 'Several times a day',
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly',
  YEARLY: 'Yearly',
}

export const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
] as const

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

export const OCCURRENCE_STATUS_LABELS: Record<TaskOccurrenceStatus, string> = {
  PENDING: 'Pending',
  IN_PROGRESS: 'In progress',
  AWAITING_APPROVAL: 'Waiting approval',
  COMPLETED: 'Completed',
  OVERDUE: 'Overdue',
  MISSED: 'Missed',
  CANCELLED: 'Cancelled',
}

/** Colour is never the only signal: the label always shows. */
export const OCCURRENCE_STATUS_TONES: Record<TaskOccurrenceStatus, string> = {
  PENDING: 'bg-amber-50 text-[#D97706] border-amber-200',
  IN_PROGRESS: 'bg-indigo-50 text-[#4F46E5] border-indigo-200',
  AWAITING_APPROVAL: 'bg-amber-50 text-amber-700 border-amber-200',
  COMPLETED: 'bg-emerald-50 text-[#059669] border-emerald-200',
  OVERDUE: 'bg-rose-50 text-[#F43F5E] border-rose-200',
  MISSED: 'bg-rose-100 text-rose-800 border-rose-300',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200',
}

export const CHECKLIST_STATUS_LABELS: Record<TaskChecklistStatus, string> = {
  DRAFT: 'Draft',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  ARCHIVED: 'Archived',
}

export const CHECKLIST_STATUS_TONES: Record<TaskChecklistStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-600 border-slate-200',
  ACTIVE: 'bg-emerald-50 text-[#059669] border-emerald-200',
  PAUSED: 'bg-amber-50 text-[#D97706] border-amber-200',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
}

const ordinal = (n: number) => {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`
}

const dayOfMonthLabel = (day: number | 'LAST' | undefined) => (day === 'LAST' ? 'the last day' : ordinal(day ?? 1))

/** 06:00 → 6:00 AM */
export const to12Hour = (hhmm: string): string => {
  const [h, m] = hhmm.split(':').map(Number)
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return hhmm
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

/** One line saying when a checklist comes due, e.g. "Daily at 6:00 AM, 6:00 PM". */
export function describeSchedule(
  type: TaskScheduleType,
  config: TaskScheduleConfig | null | undefined,
  startDate?: string | null,
): string {
  const c = config ?? {}
  switch (type) {
    case 'ONCE': {
      const date = startDate ? formatDay(startDate) : null
      const by = c.dueTime ? `, by ${to12Hour(c.dueTime)}` : ''
      return `Once${date ? ` on ${date}` : ''}${by}`
    }
    case 'MULTIPLE_DAILY':
      return c.times?.length ? `Daily at ${[...c.times].sort().map(to12Hour).join(', ')}` : 'Several times a day'
    case 'DAILY':
      return c.dueTime ? `Daily, by ${to12Hour(c.dueTime)}` : 'Daily'
    case 'WEEKLY': {
      const days = (c.daysOfWeek?.length ? c.daysOfWeek : [1])
        .slice()
        .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
        .map((d) => WEEKDAYS.find((w) => w.value === d)?.label)
        .join(', ')
      return `Weekly on ${days}`
    }
    case 'MONTHLY':
      return `Monthly on ${dayOfMonthLabel(c.dayOfMonth)}`
    case 'QUARTERLY': {
      const month = ['first', 'second', 'third'][(c.monthInQuarter ?? 1) - 1]
      return `Quarterly: ${dayOfMonthLabel(c.dayOfMonth)} of the ${month} month`
    }
    case 'YEARLY':
      return `Yearly on ${dayOfMonthLabel(c.dayOfMonth)} ${MONTHS[(c.month ?? 1) - 1]}`
  }
}

/** 2026-12-23 → 23 Dec 2026 */
const formatDay = (ymd: string): string => {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  return y && m && d ? `${d} ${MONTHS[m - 1]?.slice(0, 3)} ${y}` : ymd
}

export const personName = (person?: TaskPerson | null): string => {
  if (!person) return ''
  const name = [person.profile?.firstName, person.profile?.lastName].filter(Boolean).join(' ').trim()
  return name || person.username || person.email || ''
}

/** Who an assignment is for, e.g. "Housekeeping (everyone)". */
export function describeAssignment(a: TaskAssignment): string {
  switch (a.targetType) {
    case 'DEPARTMENT':
      return `${a.department?.name ?? 'Department'} department`
    case 'TEAM':
      return `${personName(a.manager) || 'Admin'}'s team`
    case 'ADMIN':
      return `${personName(a.user) || 'Admin'} (admin)`
    case 'USER':
      return `${personName(a.user) || 'Staff member'}`
  }
}

export const formatDateTime = (iso?: string | null): string => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })
}

const istFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** The date and time now in India (IST), whatever the browser's own time zone is: checklists run on Indian time. */
export function istNow(at: Date = new Date()): { ymd: string; hhmm: string } {
  const p = Object.fromEntries(istFormat.formatToParts(at).map((x) => [x.type, x.value]))
  return { ymd: `${p.year}-${p.month}-${p.day}`, hhmm: `${p.hour}:${p.minute}` }
}

const toHHmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/**
 * The earliest sensible "opens at" and a "due by" for a checklist that starts today: the next five-minute mark
 * (so the default is never already in the past), and an hour later or 18:00, whichever is later. Late in the day
 * both are capped at 23:58 / 23:59.
 */
export function defaultTimesFrom(nowHHmm: string): { opens: string; due: string } {
  const [h, m] = nowHHmm.split(':').map(Number)
  const opens = Math.min(Math.ceil(((h ?? 0) * 60 + (m ?? 0) + 1) / 5) * 5, 23 * 60 + 58)
  const due = Math.min(Math.max(opens + 60, 18 * 60), 23 * 60 + 59)
  return { opens: toHHmm(opens), due: toHHmm(due) }
}

/** "just now", "5 min ago", "3 h ago", "2 d ago", then a short date. */
export function timeAgo(iso?: string | null, now: Date = new Date()): string {
  if (!iso) return ''
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return ''
  const minutes = Math.round((now.getTime() - then.getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days} d ago`
  return then.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const spanText = (minutes: number): string => {
  if (minutes < 60) return `${Math.max(minutes, 1)} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const rest = minutes % 60
    return rest ? `${hours} h ${rest} min` : `${hours} h`
  }
  const days = Math.floor(hours / 24)
  return `${days} d${hours % 24 ? ` ${hours % 24} h` : ''}`
}

/** "Due in 2 h 10 min" / "Overdue by 35 min", with a tone so the UI can colour it. */
export function dueCountdown(dueAt: string, now: Date = new Date()): { text: string; tone: 'ok' | 'soon' | 'late' } {
  const due = new Date(dueAt).getTime()
  if (Number.isNaN(due)) return { text: '', tone: 'ok' }
  const minutes = Math.round((due - now.getTime()) / 60000)
  if (minutes < 0) return { text: `Overdue by ${spanText(-minutes)}`, tone: 'late' }
  return { text: `Due in ${spanText(minutes)}`, tone: minutes <= 60 ? 'soon' : 'ok' }
}

/** Left accent colour per task status, used for the stripe on a card. */
export const OCCURRENCE_STATUS_ACCENT: Record<TaskOccurrenceStatus, string> = {
  PENDING: 'bg-amber-400',
  IN_PROGRESS: 'bg-indigo-500',
  AWAITING_APPROVAL: 'bg-amber-500',
  COMPLETED: 'bg-emerald-500',
  OVERDUE: 'bg-rose-500',
  MISSED: 'bg-rose-700',
  CANCELLED: 'bg-slate-300',
}

export const CHECKLIST_STATUS_ACCENT: Record<TaskChecklistStatus, string> = {
  DRAFT: 'bg-slate-300',
  ACTIVE: 'bg-emerald-500',
  PAUSED: 'bg-amber-400',
  ARCHIVED: 'bg-slate-300',
}

/** "Opens in 4 h 10 min" for a task that has not opened yet, else null. */
/** Every department of a checklist or task. */
export const departmentsOf = (row: { departmentId?: string | null; departmentIds?: string[] | null }): string[] =>
  row.departmentIds?.length ? row.departmentIds : row.departmentId ? [row.departmentId] : []

export function opensCountdown(scheduledFor: string, now: Date = new Date()): string | null {
  const opens = new Date(scheduledFor).getTime()
  if (Number.isNaN(opens) || opens <= now.getTime()) return null
  return `Opens in ${spanText(Math.round((opens - now.getTime()) / 60000))}`
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Which day / week / month / quarter a generated task is for, in IST: "24 Dec 2026", "Week of 22 Dec", "Q4 2026". */
export function periodLabel(scheduleType: TaskScheduleType, scheduledFor: string): string {
  const ms = new Date(scheduledFor).getTime()
  if (Number.isNaN(ms)) return ''
  const d = new Date(ms + 330 * 60_000)
  const day = d.getUTCDate()
  const month = MONTH_SHORT[d.getUTCMonth()]!
  const year = d.getUTCFullYear()
  switch (scheduleType) {
    case 'WEEKLY': {
      const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000)
      return `Week of ${monday.getUTCDate()} ${MONTH_SHORT[monday.getUTCMonth()]}`
    }
    case 'MONTHLY':
      return `${month} ${year}`
    case 'QUARTERLY':
      return `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${year}`
    case 'YEARLY':
      return String(year)
    default:
      return `${day} ${month} ${year}`
  }
}
