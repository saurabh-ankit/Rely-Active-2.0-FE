import type { PettyCashPagination, PettyCashType, PettyCashUserRef } from './pettyCash'

/** One line of a resident's own money: what the family added, what was spent for them. */
export interface ResidentPettyCashEntry {
  id: string
  residentId: string
  locationId: string
  /** ISO timestamp; only the calendar date matters. */
  date: string
  amount: number | string
  type: PettyCashType
  category: string
  description: string
  /** The uploaded proof (bill or receipt). */
  proofUrl: string | null
  /** Money added is billed to the flat; once it is on an invoice the entry is locked. */
  invoiced?: boolean
  isDeleted: boolean
  deletionReason: string | null
  createdAt: string
  createdByUser?: PettyCashUserRef | null
  deletedByUser?: PettyCashUserRef | null
}

export interface ResidentPettyCashSummary {
  totalEntries: number
  totalAdded: number
  totalDeducted: number
  balance: number
}

export interface ResidentPettyCashQueryParams {
  page?: number
  limit?: number
  type?: PettyCashType
  category?: string
  search?: string
  startDate?: string
  endDate?: string
}

export interface ResidentPettyCashEntryInput {
  date: string
  amount: number
  type: PettyCashType
  category: string
  description: string
  proof?: File | null
}

export type ResidentPettyCashPagination = PettyCashPagination
