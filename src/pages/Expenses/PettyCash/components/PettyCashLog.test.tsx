import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PettyCashEntry } from '@/lib/types/pettyCash'
import PettyCashLog from './PettyCashLog'

const entry = (patch: Partial<PettyCashEntry>): PettyCashEntry =>
  ({
    id: 'e1',
    locationId: 'l1',
    date: '2026-12-18T00:00:00.000Z',
    amount: 50000,
    type: 'ADD',
    category: 'Water Supply',
    categoryId: 'c1',
    allocationMode: 'SINGLE_CATEGORY',
    allocationGroupId: null,
    categoryPercentage: null,
    description: 'test',
    sourceType: 'MANUAL',
    paymentMode: 'CASH',
    referenceNumber: null,
    otherThanPOVendor: null,
    residentId: null,
    priceToResident: null,
    pdfUrl: null,
    poNumbers: [],
    isDeleted: false,
    deletionReason: null,
    createdAt: '2026-12-18T05:00:00.000Z',
    ...patch,
  }) as PettyCashEntry

let entries: PettyCashEntry[] = []

vi.mock('@/hooks/react-query/pettyCash', () => ({
  usePettyCashCategories: () => ({ data: { data: { categories: [] } } }),
  usePettyCashEntries: () => ({
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    data: { data: { entries, pagination: { total: entries.length, page: 1, limit: 10, totalPages: 1 } } },
  }),
}))

const renderLog = () =>
  render(<PettyCashLog departmentId={null} canUpdate canDelete onEdit={() => undefined} onDelete={() => undefined} />)

describe('PettyCashLog description', () => {
  afterEach(cleanup)

  it('shows just the description for money added: no stray 0 from an empty PO list', () => {
    entries = [entry({ poNumbers: [] })]
    renderLog()
    const cell = screen.getByText('test').parentElement!
    expect(cell).toHaveTextContent(/^test$/)
  })

  it('shows the vendor, reference and PO numbers of a spend, joined', () => {
    entries = [
      entry({
        type: 'DEDUCT',
        description: 'Pharmacy bill',
        otherThanPOVendor: 'Appolo',
        referenceNumber: 'R-9',
        poNumbers: ['PO-1', 'PO-2'],
      }),
    ]
    renderLog()
    expect(screen.getByText('Appolo · Ref R-9 · PO PO-1, PO-2')).toBeInTheDocument()
  })
})
