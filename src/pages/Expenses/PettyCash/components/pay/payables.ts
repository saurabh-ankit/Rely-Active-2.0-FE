import type { PayableAssetService, PayableBill, PayableKind, PayablePurchaseOrder } from '@/lib/types/vendorPayment'
import type { VendorAccount, DueTicket } from '@/lib/types/serviceBilling'
import { formatDateDisplay } from '../../constants'

/** Everyone the property can owe: vendors by what they are owed for, and outsourced staff for their tickets. */
export type PayeeKind = PayableKind | 'STAFF'

export const PAYEE_KIND_LABELS: Record<PayeeKind, string> = {
  BILL: 'Bill',
  PO: 'Purchase order',
  SERVICE: 'Asset service',
  STAFF: 'Outsourced',
}

/** One thing that is owed: a bill, a purchase order or a completed asset service. */
export interface PayItem {
  id: string
  label: string
  detail: string
  total: number
  paid: number
  outstanding: number
  /** The category it was already booked to, if any. */
  categoryId?: string | null
}

export interface Payee {
  /** The kind and who it is: one vendor can be owed for bills and for purchase orders, paid separately. */
  key: string
  kind: PayeeKind
  id: string
  name: string
  owed: number
  /**
   * Empty for outsourced staff, whose tickets are loaded once they are chosen.
   * Not called `items`: the searchable list would take a payee with that field for a group of options.
   */
  dues: PayItem[]
}

/** What Pay opens with: something owed (from its row in the register), or a person. */
export type PayTarget = { kind: PayableKind; itemId: string } | { kind: 'STAFF'; vendorUserId: string; name: string }

export const money = (value: number) => Math.round(value * 100) / 100

const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

const joined = (...parts: Array<string | null | undefined | false>) => parts.filter(Boolean).join(' · ')

export function buildPayees(owed: {
  bills: PayableBill[]
  orders: PayablePurchaseOrder[]
  services: PayableAssetService[]
  people: VendorAccount[]
  /** Nobody pays themselves. */
  myId: string | undefined
}): Payee[] {
  const payees = new Map<string, Payee>()
  const add = (kind: PayableKind, id: string, name: string, item: PayItem) => {
    const key = `${kind}:${id}`
    const payee = payees.get(key) ?? { key, kind, id, name, owed: 0, dues: [] }
    payee.dues.push(item)
    payee.owed = money(payee.owed + item.outstanding)
    payees.set(key, payee)
  }
  for (const b of owed.bills) {
    add('BILL', b.vendorKey, b.vendorName, {
      id: b.id,
      label: b.particulars,
      detail: joined(b.paymentNumber, b.billNumber && `Bill ${b.billNumber}`, formatDateDisplay(b.expenseDate)),
      total: b.total,
      paid: b.paid,
      outstanding: b.outstanding,
      categoryId: b.categoryId,
    })
  }
  for (const o of owed.orders) {
    add('PO', o.supplierId, o.supplierName, {
      id: o.id,
      label: o.poNumber,
      detail: formatDateDisplay(o.createdAt),
      total: o.total,
      paid: o.paid,
      outstanding: o.outstanding,
    })
  }
  for (const s of owed.services) {
    add('SERVICE', s.assetVendorId, s.assetVendorName, {
      id: s.id,
      label: joined(titleCase(s.serviceType), s.assetLabel),
      detail: s.completedDate ? `Completed ${formatDateDisplay(s.completedDate)}` : '',
      total: s.total,
      paid: s.paid,
      outstanding: s.outstanding,
    })
  }
  for (const p of owed.people) {
    if (p.dueTickets === 0 || p.vendorUserId === owed.myId) continue
    const key = `STAFF:${p.vendorUserId}`
    payees.set(key, { key, kind: 'STAFF', id: p.vendorUserId, name: p.name, owed: p.owed, dues: [] })
  }
  return [...payees.values()].sort((a, b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind))
}

export const payeeOf = (payees: Payee[], target: PayTarget | null): Payee | undefined =>
  !target
    ? undefined
    : target.kind === 'STAFF'
      ? payees.find((p) => p.kind === 'STAFF' && p.id === target.vendorUserId)
      : payees.find((p) => p.kind === target.kind && p.dues.some((i) => i.id === target.itemId))

/** The server's limit for one payment. */
export const MAX_TICKETS_PER_PAYMENT = 100

const round = (value: number) => Math.round(value * 100) / 100

/** Tickets closed up to a day; all of them when no day is chosen. */
export const closedUpTo = (tickets: DueTicket[], day: string) =>
  day ? tickets.filter((t) => t.closedOn <= day) : tickets

export const totalOwed = (tickets: DueTicket[]) => round(tickets.reduce((sum, t) => sum + t.owed, 0))

/** Why the chosen tickets cannot be paid from a category holding `balance`, or null. */
export function settleError(selected: DueTicket[], balance: number | undefined): string | null {
  if (selected.length === 0) return 'Choose at least one ticket'
  if (selected.length > MAX_TICKETS_PER_PAYMENT) {
    return `Pay at most ${MAX_TICKETS_PER_PAYMENT} tickets at a time. Choose an earlier date.`
  }
  if (balance === undefined) return 'Choose a petty cash category'
  if (totalOwed(selected) > balance) {
    return 'This petty cash category does not have enough. Add money to it, choose fewer tickets, or choose another category.'
  }
  return null
}
