import { describe, expect, it } from 'vitest'
import {
  defaultTimesFrom,
  describeSchedule,
  dueCountdown,
  istNow,
  opensCountdown,
  periodLabel,
  personName,
  timeAgo,
  to12Hour,
} from './constants'

describe('to12Hour', () => {
  it('formats clock times', () => {
    expect(to12Hour('06:00')).toBe('6:00 AM')
    expect(to12Hour('00:30')).toBe('12:30 AM')
    expect(to12Hour('12:00')).toBe('12:00 PM')
    expect(to12Hour('18:45')).toBe('6:45 PM')
  })
})

describe('describeSchedule', () => {
  it('describes each schedule type', () => {
    expect(describeSchedule('MULTIPLE_DAILY', { times: ['18:00', '06:00'] })).toBe('Daily at 6:00 AM, 6:00 PM')
    expect(describeSchedule('ONCE', { dueTime: '18:00' }, '2026-12-23')).toBe('Once on 23 Dec 2026, by 6:00 PM')
    expect(describeSchedule('DAILY', {})).toBe('Daily')
    expect(describeSchedule('DAILY', { dueTime: '18:00' })).toBe('Daily, by 6:00 PM')
    expect(describeSchedule('WEEKLY', { daysOfWeek: [0, 3] })).toBe('Weekly on Wed, Sun')
    expect(describeSchedule('MONTHLY', { dayOfMonth: 'LAST' })).toBe('Monthly on the last day')
    expect(describeSchedule('MONTHLY', { dayOfMonth: 22 })).toBe('Monthly on 22nd')
    expect(describeSchedule('QUARTERLY', { monthInQuarter: 2, dayOfMonth: 15 })).toBe(
      'Quarterly: 15th of the second month',
    )
    expect(describeSchedule('YEARLY', { month: 2, dayOfMonth: 1 })).toBe('Yearly on 1st February')
  })
})

describe('personName', () => {
  it('prefers the profile name, then the username', () => {
    expect(personName({ id: '1', profile: { firstName: 'Asha', lastName: 'Rao' }, username: 'asha' })).toBe('Asha Rao')
    expect(personName({ id: '1', username: 'asha' })).toBe('asha')
    expect(personName(null)).toBe('')
  })
})

describe('istNow', () => {
  it('reads the clock in India, not the browser zone', () => {
    // 20:00 UTC on the 23rd is 01:30 on the 24th in India
    expect(istNow(new Date('2026-12-23T20:00:00Z'))).toEqual({ ymd: '2026-12-24', hhmm: '01:30' })
    expect(istNow(new Date('2026-12-23T00:30:00Z'))).toEqual({ ymd: '2026-12-23', hhmm: '06:00' })
  })
})

describe('defaultTimesFrom', () => {
  it('starts at the next five-minute mark, never in the past', () => {
    expect(defaultTimesFrom('15:32')).toEqual({ opens: '15:35', due: '18:00' })
    expect(defaultTimesFrom('15:35')).toEqual({ opens: '15:40', due: '18:00' })
  })

  it('leaves an hour to finish and is capped at the end of the day', () => {
    expect(defaultTimesFrom('17:50')).toEqual({ opens: '17:55', due: '18:55' })
    expect(defaultTimesFrom('23:57')).toEqual({ opens: '23:58', due: '23:59' })
  })
})

describe('timeAgo / dueCountdown', () => {
  const now = new Date('2026-12-23T10:00:00Z')

  it('describes how long ago something happened', () => {
    expect(timeAgo('2026-12-23T09:59:50Z', now)).toBe('just now')
    expect(timeAgo('2026-12-23T09:30:00Z', now)).toBe('30 min ago')
    expect(timeAgo('2026-12-23T07:00:00Z', now)).toBe('3 h ago')
    expect(timeAgo('2026-12-21T10:00:00Z', now)).toBe('2 d ago')
    expect(timeAgo(undefined, now)).toBe('')
  })

  it('counts down to the due time and flags late and urgent tasks', () => {
    expect(dueCountdown('2026-12-23T12:10:00Z', now)).toEqual({ text: 'Due in 2 h 10 min', tone: 'ok' })
    expect(dueCountdown('2026-12-23T10:30:00Z', now)).toEqual({ text: 'Due in 30 min', tone: 'soon' })
    expect(dueCountdown('2026-12-23T09:25:00Z', now)).toEqual({ text: 'Overdue by 35 min', tone: 'late' })
  })
})

describe('opensCountdown', () => {
  const now = new Date('2026-12-24T09:00:00Z')
  it('says when a task that has not opened yet will open', () => {
    expect(opensCountdown('2026-12-24T13:30:00Z', now)).toBe('Opens in 4 h 30 min')
    expect(opensCountdown('2026-12-24T09:20:00Z', now)).toBe('Opens in 20 min')
  })
  it('is null once the task has opened', () => {
    expect(opensCountdown('2026-12-24T08:00:00Z', now)).toBeNull()
  })
})

describe('periodLabel', () => {
  it('names the period a task is for, in IST', () => {
    // 24 Dec 2026 19:00 IST
    const at = '2026-12-24T13:30:00.000Z'
    expect(periodLabel('DAILY', at)).toBe('24 Dec 2026')
    expect(periodLabel('ONCE', at)).toBe('24 Dec 2026')
    expect(periodLabel('WEEKLY', at)).toBe('Week of 21 Dec')
    expect(periodLabel('MONTHLY', at)).toBe('Dec 2026')
    expect(periodLabel('QUARTERLY', at)).toBe('Q4 2026')
    expect(periodLabel('YEARLY', at)).toBe('2026')
  })

  it('uses the IST date even when UTC is still the previous day', () => {
    expect(periodLabel('DAILY', '2026-12-23T19:00:00.000Z')).toBe('24 Dec 2026')
  })
})
