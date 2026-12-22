import { describe, expect, it } from 'vitest'
import { decimalOnly, digitsOnly } from './inputFilters'

describe('digitsOnly', () => {
  it('drops everything that is not a digit and stops at the limit', () => {
    expect(digitsOnly(10)('98745abc63111222')).toBe('9874563111')
    expect(digitsOnly(10)('+91 98-7456')).toBe('91987456')
    expect(digitsOnly(10)('')).toBe('')
  })
})

describe('decimalOnly', () => {
  const price = decimalOnly(8)
  it('keeps digits and one point, at most two decimals', () => {
    expect(price('12.345')).toBe('12.34')
    expect(price('1.2.3')).toBe('1.23')
    expect(price('.5')).toBe('.5')
    expect(price('250.')).toBe('250.')
  })
  it('refuses signs, exponents and letters', () => {
    expect(price('-5')).toBe('5')
    expect(price('1e5')).toBe('15')
    expect(price('abc')).toBe('')
  })
  it('limits the digits before the point', () => {
    expect(price('123456789')).toBe('12345678')
    expect(price('123456789.55')).toBe('12345678.55')
  })
})
