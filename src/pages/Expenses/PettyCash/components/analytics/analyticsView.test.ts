import { describe, expect, it } from 'vitest'
import type { DepartmentAnalytics, PettyCashAnalytics } from '@/lib/types/pettyCash'
import {
  barWidth,
  bulletScale,
  deficitReason,
  deficits,
  filterDepartments,
  formatLakh,
  fundsMix,
  sortDepartments,
  spentLabel,
  spentPercent,
  totalsFor,
} from './analyticsView'

const dept = (label: string, added: number, expense: number, residentAdded = 0): DepartmentAnalytics => ({
  key: label.toLowerCase(),
  label,
  added,
  expense,
  residentAdded,
  net: added + residentAdded - expense,
  expenseSplit: { pettyCash: expense, vendor: 0 },
})

const event = dept('Event', 45000, 20750)
const concierge = dept('Concierge', 30000, 6100, 9441.52)
const amenities = dept('Amenities', 233, 10100)
const housekeeping = dept('Housekeeping', 0, 5550)
const finance = dept('Finance', 0, 400)
const idle = dept('Idle', 0, 0)
const all = [event, concierge, amenities, housekeeping, finance]

describe('spent share', () => {
  it('is the expense over what was added plus what residents paid', () => {
    expect(spentPercent(event)).toBe(46)
    expect(spentPercent(concierge)).toBe(15)
    expect(spentPercent(amenities)).toBe(4335)
  })

  it('has no share without funds, and says so', () => {
    expect(spentPercent(housekeeping)).toBeNull()
    expect(spentLabel(housekeeping)).toBe('No funds')
    expect(spentLabel(idle)).toBe('—')
    expect(spentLabel(event)).toBe('46%')
  })
})

describe('bars', () => {
  it('scales to the longest of funds or expense, and keeps a small value visible', () => {
    expect(bulletScale(all)).toBe(45000)
    expect(barWidth(22500, 45000)).toBe(50)
    expect(barWidth(10, 45000, 1.2)).toBe(1.2)
    expect(barWidth(0, 45000, 1.2)).toBe(0)
    expect(barWidth(100000, 45000)).toBe(100)
  })
})

describe('deficits', () => {
  it('lists the departments that spent more than they had, the deepest first', () => {
    expect(deficits(all).map((d) => d.label)).toEqual(['Amenities', 'Housekeeping', 'Finance'])
  })

  it('explains each one', () => {
    expect(deficitReason(amenities)).toBe('4335% spent — ₹233 funds vs ₹10,100 expense')
    expect(deficitReason(housekeeping)).toBe('No funds allocated')
  })
})

describe('fundsMix', () => {
  it('shares the three measures of their sum', () => {
    const mix = fundsMix({ added: 222233, residentAdded: 17741.65, expense: 81390, net: 158584.65 })
    expect(mix.map((m) => m.share)).toEqual([69.2, 5.5, 25.3])
  })

  it('has zero shares with nothing to share', () => {
    expect(fundsMix({ added: 0, residentAdded: 0, expense: 0, net: 0 }).map((m) => m.share)).toEqual([0, 0, 0])
  })
})

describe('totalsFor', () => {
  const analytics: PettyCashAnalytics = {
    totals: { added: 100, expense: 40, residentAdded: 10, net: 70 },
    departments: [event],
    trend: [],
  }

  it('gives the totals of one department, or of everything', () => {
    expect(totalsFor(analytics, 'event')).toEqual({ added: 45000, expense: 20750, residentAdded: 0, net: 24250 })
    expect(totalsFor(analytics, null)).toBe(analytics.totals)
    expect(totalsFor(analytics, 'gone')).toBe(analytics.totals)
  })
})

describe('sortDepartments', () => {
  it('keeps the server order without a column', () => {
    expect(sortDepartments(all, null, 'asc')).toBe(all)
  })

  it('sorts by name and by number, both ways', () => {
    expect(sortDepartments(all, 'label', 'asc').map((d) => d.label)[0]).toBe('Amenities')
    expect(sortDepartments(all, 'net', 'desc').map((d) => d.label)[0]).toBe('Concierge')
    expect(sortDepartments(all, 'net', 'asc').map((d) => d.label)[0]).toBe('Amenities')
  })

  it('puts "No funds" as the most spent', () => {
    const order = sortDepartments(all, 'spent', 'desc').map((d) => d.label)
    expect(order.slice(0, 2).sort()).toEqual(['Finance', 'Housekeeping'])
    expect(order[2]).toBe('Amenities')
  })

  it('does not change the list it is given', () => {
    const copy = [...all]
    sortDepartments(all, 'net', 'asc')
    expect(all).toEqual(copy)
  })
})

describe('filterDepartments', () => {
  it('splits overspent from healthy and searches by name', () => {
    expect(filterDepartments(all, 'deficit', '')).toHaveLength(3)
    expect(filterDepartments(all, 'healthy', '').map((d) => d.label)).toEqual(['Event', 'Concierge'])
    expect(filterDepartments(all, 'all', ' CONC ').map((d) => d.label)).toEqual(['Concierge'])
    expect(filterDepartments(all, 'deficit', 'event')).toEqual([])
  })
})

describe('formatLakh', () => {
  it('shows lakhs and crores with two decimals, and small amounts in full', () => {
    expect(formatLakh(158584.65)).toBe('₹1.59L')
    expect(formatLakh(240000)).toBe('₹2.40L')
    expect(formatLakh(25000000)).toBe('₹2.50Cr')
    expect(formatLakh(24250)).toBe('₹24,250')
  })

  it('puts the sign first', () => {
    expect(formatLakh(-9867)).toBe('-₹9,867')
    expect(formatLakh(-150000)).toBe('-₹1.50L')
  })
})
