/** Keeps only digits, up to `max` of them (a phone number: no letters, spaces or signs). */
export const digitsOnly = (max: number) => (value: string) => value.replace(/\D/g, '').slice(0, max)

/**
 * A plain decimal number: digits and one point, at most `maxInt` digits before it and `maxDecimals` after.
 * No minus, no exponent, so typed or pasted junk never reaches the form.
 */
export const decimalOnly =
  (maxInt: number, maxDecimals = 2) =>
  (value: string) => {
    const cleaned = value.replace(/[^\d.]/g, '')
    const point = cleaned.indexOf('.')
    if (point === -1) return cleaned.slice(0, maxInt)
    const whole = cleaned.slice(0, point).slice(0, maxInt)
    const fraction = cleaned
      .slice(point + 1)
      .replace(/\./g, '')
      .slice(0, maxDecimals)
    return `${whole}.${fraction}`
  }

/** Mirrors the database: money columns hold at most 10 digits before the point and 2 after. */
export const MAX_AMOUNT = 9_999_999_999.99

/** Length limits shared by the form's inputs and its checks (the same as the server's). */
export const LIMITS = {
  phone: 10,
  name: 255,
  email: 255,
  address: 500,
  billNumber: 120,
  particulars: 2000,
  itemName: 255,
  bank: 150,
  reference: 150,
  paymentNote: 1000,
  remarks: 2000,
} as const
