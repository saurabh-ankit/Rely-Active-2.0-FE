import { differenceInYears, format, isValid, parseISO } from 'date-fns'

const parseDate = (value?: string | null) => {
  if (!value) return null
  const date = parseISO(value)
  return isValid(date) ? date : null
}

/** "11 Nov 1960 (65 yrs)" */
export const formatDob = (value?: string | null) => {
  const date = parseDate(value)
  return date ? `${format(date, 'dd MMM yyyy')} (${differenceInYears(new Date(), date)} yrs)` : null
}

export const formatDate = (value?: string | null) => {
  const date = parseDate(value)
  return date ? format(date, 'dd MMM yyyy') : null
}
