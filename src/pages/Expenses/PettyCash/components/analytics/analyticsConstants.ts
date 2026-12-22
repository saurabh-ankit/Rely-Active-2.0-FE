/** The three measures, each with one fixed colour on every chart, tile and legend dot. */
export const MEASURES = [
  { key: 'added', label: 'Budget added', color: '#10B981' },
  { key: 'expense', label: 'Expense', color: '#F43F5E' },
  { key: 'residentAdded', label: 'Added by resident', color: '#4F46E5' },
] as const

export type MeasureKey = (typeof MEASURES)[number]['key']

export const COLOR = {
  added: '#10B981',
  expense: '#F43F5E',
  residentAdded: '#4F46E5',
  navy: '#0F172A',
} as const
