import { describe, expect, it } from 'vitest'
import { taskChecklistFormSchema, validateTaskChecklistForm } from './taskChecklist'

const base = {
  title: 'Daily housekeeping',
  scheduleType: 'DAILY' as const,
  scheduleConfig: {},
  startDate: '2026-12-23',
  reminderMinutesBefore: 60,
  status: 'ACTIVE' as const,
  items: [{ title: 'Mop lobby', isMandatory: true, requiresEvidence: false }],
  assignments: [{ targetType: 'DEPARTMENT' as const, departmentId: 'd1', completionMode: 'EACH' as const }],
}

const firstMessage = (input: unknown) => {
  const result = taskChecklistFormSchema.safeParse(input)
  return result.success ? null : result.error.issues[0]?.message
}

describe('taskChecklistFormSchema', () => {
  it('accepts a daily checklist for a department', () => {
    expect(taskChecklistFormSchema.safeParse(base).success).toBe(true)
  })

  it('needs a title and at least one item', () => {
    expect(firstMessage({ ...base, title: ' ' })).toBe('Title is required')
    expect(firstMessage({ ...base, items: [] })).toBe('Add at least one item')
  })

  it('needs times for a multiple-daily checklist, each once', () => {
    expect(firstMessage({ ...base, scheduleType: 'MULTIPLE_DAILY' })).toBe('Add at least one time of day')
    expect(
      firstMessage({ ...base, scheduleType: 'MULTIPLE_DAILY', scheduleConfig: { times: ['06:00', '06:00'] } }),
    ).toBe('Each time of day can only be added once')
    expect(
      taskChecklistFormSchema.safeParse({
        ...base,
        scheduleType: 'MULTIPLE_DAILY',
        scheduleConfig: { times: ['06:00', '18:00'] },
      }).success,
    ).toBe(true)
  })

  it('needs a weekday for a weekly checklist', () => {
    expect(firstMessage({ ...base, scheduleType: 'WEEKLY' })).toBe('Choose at least one day of the week')
  })

  it('rejects an end date before the start date', () => {
    expect(firstMessage({ ...base, endDate: '2026-12-01' })).toBe('End date cannot be before the start date')
  })

  it('needs a target for a unit, and a person for each assignment', () => {
    expect(
      firstMessage({
        ...base,
        items: [{ title: 'Cover flats', isMandatory: true, requiresEvidence: false, unitLabel: 'apartments' }],
      }),
    ).toBe('A unit (e.g. apartments) needs a target count')
    expect(firstMessage({ ...base, assignments: [{ targetType: 'USER', userId: '', completionMode: 'EACH' }] })).toBe(
      'Choose a staff member',
    )
  })
})

describe('validateTaskChecklistForm', () => {
  const opts = { isNew: true, today: '2026-12-23', nowHHmm: '15:00' }

  it('accepts a valid new checklist', () => {
    const { data, errors } = validateTaskChecklistForm(base, opts)
    expect(errors).toEqual({})
    expect(data).not.toBeNull()
  })

  it('keys each problem to its field', () => {
    const { errors } = validateTaskChecklistForm(
      {
        ...base,
        title: '',
        endDate: '2026-12-01',
        reminderMinutesBefore: 5000,
        items: [{ ...base.items[0], title: '' }],
      },
      opts,
    )
    expect(errors.title).toBe('Title is required')
    expect(errors.endDate).toBe('End date cannot be before the start date')
    expect(errors.reminderMinutesBefore).toMatch(/1440/)
    expect(errors['items.0.title']).toBe('Every item needs a title')
  })

  it('does not let a new checklist start in the past, but lets an existing one keep its date', () => {
    expect(validateTaskChecklistForm({ ...base, startDate: '2026-12-01' }, opts).errors.startDate).toBe(
      'Start date cannot be in the past',
    )
    expect(validateTaskChecklistForm({ ...base, startDate: '2026-12-01' }, { ...opts, isNew: false }).errors).toEqual(
      {},
    )
  })

  it('needs the due time after the opening time within one day', () => {
    const errors = validateTaskChecklistForm(
      { ...base, scheduleConfig: { time: '18:00', dueTime: '06:00' } },
      opts,
    ).errors
    expect(errors['scheduleConfig.dueTime']).toBe('Due time must be after the opening time')
    // A multi-day window may end earlier in the day than it opens
    expect(
      validateTaskChecklistForm(
        { ...base, scheduleType: 'MONTHLY', scheduleConfig: { time: '18:00', dueTime: '06:00' } },
        opts,
      ).errors,
    ).toEqual({})
  })

  it('refuses a one-time checklist whose time has already passed today', () => {
    const once = { ...base, scheduleType: 'ONCE' as const, scheduleConfig: { time: '06:00', dueTime: '14:00' } }
    expect(validateTaskChecklistForm(once, opts).errors['scheduleConfig.dueTime']).toMatch(
      /later than the current time/,
    )
    expect(validateTaskChecklistForm({ ...once, startDate: '2026-12-24' }, opts).errors).toEqual({})
  })

  it('refuses opening and due times earlier than now (IST) when a daily checklist starts today', () => {
    const daily = (config: object) => ({ ...base, scheduleConfig: config })
    expect(validateTaskChecklistForm(daily({ time: '09:00' }), opts).errors['scheduleConfig.time']).toMatch(
      /earlier than the current time \(15:00 IST\)/,
    )
    expect(validateTaskChecklistForm(daily({ time: '15:00', dueTime: '18:00' }), opts).errors).toEqual({})
    expect(validateTaskChecklistForm(daily({ dueTime: '15:00' }), opts).errors['scheduleConfig.dueTime']).toMatch(
      /later than the current time/,
    )
    // Tomorrow, or an existing checklist, has no such limit
    expect(validateTaskChecklistForm({ ...daily({ time: '06:00' }), startDate: '2026-12-24' }, opts).errors).toEqual({})
    expect(validateTaskChecklistForm(daily({ time: '06:00' }), { ...opts, isNew: false }).errors).toEqual({})
  })

  it('refuses a several-times-a-day slot that has already passed', () => {
    const multi = { ...base, scheduleType: 'MULTIPLE_DAILY' as const, scheduleConfig: { times: ['06:00', '16:00'] } }
    expect(validateTaskChecklistForm(multi, opts).errors['scheduleConfig.times']).toMatch(/already passed/)
    expect(validateTaskChecklistForm({ ...multi, scheduleConfig: { times: ['16:00', '20:00'] } }, opts).errors).toEqual(
      {},
    )
  })

  it('asks for an assignee when publishing, but not for a draft', () => {
    expect(validateTaskChecklistForm({ ...base, assignments: [] }, opts).errors.assignments).toMatch(/Choose who/)
    expect(validateTaskChecklistForm({ ...base, assignments: [], status: 'DRAFT' }, opts).errors).toEqual({})
  })
})
