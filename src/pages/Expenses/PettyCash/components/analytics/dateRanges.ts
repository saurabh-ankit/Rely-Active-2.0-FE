import { endOfMonth, format, startOfMonth, subMonths } from 'date-fns'

export type RangePreset = 'all' | 'this-month' | 'last-3-months' | 'this-fy' | 'custom'

export interface DateRange {
  /** YYYY-MM-DD, or '' for no limit. */
  start: string
  end: string
}

export const PRESETS: { key: Exclude<RangePreset, 'custom'>; label: string }[] = [
  { key: 'all', label: 'All time' },
  { key: 'this-month', label: 'This month' },
  { key: 'last-3-months', label: 'Last 3 months' },
  { key: 'this-fy', label: 'This financial year' },
]

const ymd = (date: Date) => format(date, 'yyyy-MM-dd')

/** The range a preset stands for on `today`. The financial year runs April to March. */
export function presetRange(preset: Exclude<RangePreset, 'custom'>, today = new Date()): DateRange {
  switch (preset) {
    case 'this-month':
      return { start: ymd(startOfMonth(today)), end: ymd(endOfMonth(today)) }
    case 'last-3-months':
      return { start: ymd(startOfMonth(subMonths(today, 2))), end: ymd(endOfMonth(today)) }
    case 'this-fy': {
      const year = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1
      return { start: `${year}-04-01`, end: `${year + 1}-03-31` }
    }
    default:
      return { start: '', end: '' }
  }
}
