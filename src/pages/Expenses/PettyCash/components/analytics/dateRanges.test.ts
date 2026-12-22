import { describe, expect, it } from 'vitest'
import { presetRange } from './dateRanges'

describe('presetRange', () => {
  const today = new Date(2026, 11, 21) // 21 Dec 2026

  it('has no limits for all time', () => {
    expect(presetRange('all', today)).toEqual({ start: '', end: '' })
  })

  it('covers this month and the last three months', () => {
    expect(presetRange('this-month', today)).toEqual({ start: '2026-12-01', end: '2026-12-31' })
    expect(presetRange('last-3-months', today)).toEqual({ start: '2026-10-01', end: '2026-12-31' })
  })

  it('runs the financial year from April, also in January to March', () => {
    expect(presetRange('this-fy', today)).toEqual({ start: '2026-04-01', end: '2027-03-31' })
    expect(presetRange('this-fy', new Date(2027, 1, 10))).toEqual({ start: '2026-04-01', end: '2027-03-31' })
  })
})
