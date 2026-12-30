import { z } from 'zod'

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm')
const ymd = (label: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${label} is required`)

const scheduleConfigSchema = z.object({
  times: z.array(hhmm).optional(),
  dueAfterMinutes: z
    .number('Enter the minutes allowed')
    .int('Use a whole number of minutes')
    .min(1, 'Allow at least 1 minute')
    .max(1440, 'At most 1440 minutes (24 hours)')
    .optional(),
  time: hhmm.optional(),
  dueTime: hhmm.optional(),
  windowDays: z
    .number('Enter the number of days')
    .int('Use a whole number of days')
    .min(1, 'Allow at least 1 day')
    .max(366, 'At most 366 days')
    .optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  dayOfMonth: z.union([z.number().int().min(1).max(31), z.literal('LAST')]).optional(),
  monthInQuarter: z.number().int().min(1).max(3).optional(),
  month: z.number().int().min(1).max(12).optional(),
})

const itemSchema = z
  .object({
    id: z.string().optional(),
    title: z.string().trim().min(1, 'Every item needs a title').max(300, 'An item title is at most 300 characters'),
    description: z.string().trim().max(2000).nullable().optional(),
    isMandatory: z.boolean(),
    requiresEvidence: z.boolean(),
    targetCount: z
      .number('Enter a number')
      .int('Use a whole number')
      .min(1, 'A target must be at least 1')
      .max(100000, 'A target is at most 100000')
      .nullable()
      .optional(),
    unitLabel: z.string().trim().max(50).nullable().optional(),
  })
  .refine((item) => !item.unitLabel || !!item.targetCount, {
    message: 'A unit (e.g. apartments) needs a target count',
    path: ['unitLabel'],
  })

const assignmentSchema = z.discriminatedUnion('targetType', [
  z.object({
    targetType: z.literal('DEPARTMENT'),
    departmentId: z.string().min(1, 'Choose a department'),
    completionMode: z.enum(['EACH', 'SHARED']),
  }),
  z.object({
    targetType: z.literal('ADMIN'),
    userId: z.string().min(1, 'Choose an admin'),
    completionMode: z.enum(['EACH', 'SHARED']),
  }),
  z.object({
    targetType: z.literal('TEAM'),
    managerUserId: z.string().min(1, 'Choose the admin whose team it is'),
    completionMode: z.enum(['EACH', 'SHARED']),
  }),
  z.object({
    targetType: z.literal('USER'),
    userId: z.string().min(1, 'Choose a staff member'),
    completionMode: z.enum(['EACH', 'SHARED']),
  }),
])

export const taskChecklistFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(200, 'Title is at most 200 characters'),
    description: z.string().trim().max(5000).nullable().optional(),
    departmentIds: z.array(z.string()).max(50).optional(),
    scheduleType: z.enum(['ONCE', 'MULTIPLE_DAILY', 'DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY']),
    scheduleConfig: scheduleConfigSchema,
    startDate: ymd('Start date'),
    endDate: z.string().nullable().optional(),
    reminderMinutesBefore: z
      .number('Enter the minutes')
      .int('Use a whole number of minutes')
      .min(0, 'Cannot be negative')
      .max(1440, 'At most 1440 minutes (24 hours)'),
    status: z.enum(['DRAFT', 'ACTIVE']),
    items: z.array(itemSchema).min(1, 'Add at least one item').max(100),
    assignments: z.array(assignmentSchema).max(200),
    locationIds: z.array(z.string()).optional(),
  })
  .superRefine((value, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message })
    const config = value.scheduleConfig

    if (value.endDate && value.endDate < value.startDate) {
      issue(['endDate'], 'End date cannot be before the start date')
    }

    const times = config.times ?? []
    if (value.scheduleType === 'MULTIPLE_DAILY') {
      if (times.length === 0) issue(['scheduleConfig', 'times'], 'Add at least one time of day')
      else if (new Set(times).size !== times.length) {
        issue(['scheduleConfig', 'times'], 'Each time of day can only be added once')
      }
    }
    if (value.scheduleType === 'WEEKLY' && (config.daysOfWeek?.length ?? 0) === 0) {
      issue(['scheduleConfig', 'daysOfWeek'], 'Choose at least one day of the week')
    }

    // Within a single day the deadline must come after the opening time
    if (value.scheduleType !== 'MULTIPLE_DAILY') {
      const window = config.windowDays ?? DEFAULT_WINDOW_DAYS[value.scheduleType]
      if (window === 1 && config.time && config.dueTime && config.dueTime <= config.time) {
        issue(['scheduleConfig', 'dueTime'], 'Due time must be after the opening time')
      }
    }
  })

/** Days a task stays open when the checklist does not say (mirrors the backend). */
const DEFAULT_WINDOW_DAYS: Record<'ONCE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY', number> = {
  ONCE: 1,
  DAILY: 1,
  WEEKLY: 7,
  MONTHLY: 7,
  QUARTERLY: 14,
  YEARLY: 30,
}

export type TaskChecklistFormValues = z.infer<typeof taskChecklistFormSchema>

export interface ChecklistValidationOptions {
  /** A new checklist: it cannot start in the past, and a one-time task must still be possible today. */
  isNew: boolean
  /** Today, YYYY-MM-DD. */
  today: string
  /** The time now in India (IST), HH:mm. */
  nowHHmm: string
}

export type ChecklistErrors = Record<string, string>

/**
 * Checks the whole form. Errors are keyed by field path (`title`, `endDate`, `scheduleConfig.dueTime`,
 * `items.0.title`, `assignments`), one message each, so every field can show its own.
 */
export function validateTaskChecklistForm(
  values: unknown,
  options: ChecklistValidationOptions,
): { data: TaskChecklistFormValues | null; errors: ChecklistErrors } {
  const errors: ChecklistErrors = {}
  const parsed = taskChecklistFormSchema.safeParse(values)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'form'
      // An assignment row's own problem is shown once, at the assignments section
      const field = key.startsWith('assignments.') ? 'assignments' : key
      errors[field] ??= issue.message
    }
  }

  const v = values as Partial<TaskChecklistFormValues>
  if (options.isNew && v.startDate && /^\d{4}-\d{2}-\d{2}$/.test(v.startDate) && v.startDate < options.today) {
    errors.startDate ??=
      v.scheduleType === 'ONCE' ? 'The date cannot be in the past' : 'Start date cannot be in the past'
  }
  // A checklist that starts today and runs on its start day (one-time, daily, several times a day) cannot be
  // given times that have already passed in India
  const runsToday =
    options.isNew &&
    v.startDate === options.today &&
    (v.scheduleType === 'ONCE' || v.scheduleType === 'DAILY' || v.scheduleType === 'MULTIPLE_DAILY')
  if (runsToday) {
    const config = v.scheduleConfig ?? {}
    if (v.scheduleType === 'MULTIPLE_DAILY') {
      if ((config.times ?? []).some((t) => t && t < options.nowHHmm)) {
        errors['scheduleConfig.times'] ??=
          `A time has already passed (it is ${options.nowHHmm} in India). Use a later time or start tomorrow`
      }
    } else {
      if (config.time && config.time < options.nowHHmm) {
        errors['scheduleConfig.time'] ??= `Cannot be earlier than the current time (${options.nowHHmm} IST)`
      }
      if (config.dueTime && config.dueTime <= options.nowHHmm) {
        errors['scheduleConfig.dueTime'] ??=
          `Must be later than the current time (${options.nowHHmm} IST). Choose a later time or a later date`
      }
    }
  }
  if (options.isNew && v.status === 'ACTIVE' && (v.assignments?.length ?? 0) === 0) {
    errors.assignments ??= 'Choose who gets this checklist, or untick “Publish now” to save it as a draft'
  }

  return { data: parsed.success && Object.keys(errors).length === 0 ? parsed.data : null, errors }
}
