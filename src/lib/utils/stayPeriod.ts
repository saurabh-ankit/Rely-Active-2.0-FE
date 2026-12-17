/** A rental is an 11-month contract; a short stay lasts 1 day to 3 months. Mirrors the backend rules. */
export const RENTAL_MONTHS = 11
export const SHORT_STAY_MAX_MONTHS = 3

/** `ymd` (YYYY-MM-DD) plus whole months; a day missing in the target month lands on its last day. */
export function addMonthsYmd(ymd: string, months: number): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + months, 1))
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(d, lastDay))
  return first.toISOString().slice(0, 10)
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Earliest and latest end date allowed for a stay that starts on `moveIn`. A short stay may end the day it starts. */
export function stayEndBounds(type: 'RENTAL' | 'SHORT_STAY', moveIn: string): { min: string; max: string } {
  return type === 'RENTAL'
    ? { min: addDaysYmd(moveIn, 1), max: addMonthsYmd(moveIn, RENTAL_MONTHS) }
    : { min: moveIn, max: addMonthsYmd(moveIn, SHORT_STAY_MAX_MONTHS) }
}

/** Days from `from` to `to`, both counted (a stay that starts and ends the same day is 1 day). */
export function daysInclusive(from: string, to: string): number {
  if (to < from) return 0
  const ms = Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)
  return Math.round(ms / 86_400_000) + 1
}
