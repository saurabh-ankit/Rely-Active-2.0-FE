import type { TicketBillingInfo, TicketCharge, TicketInvoice, TicketSettlement } from './serviceBilling'
export type TicketCategory = 'REPAIR_MAINTENANCE' | 'CONCIERGE' | 'HOUSEKEEPING' | 'FOOD' | 'OTHER'
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' | 'CRITICAL'
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'ON_HOLD' | 'RESOLVED' | 'CLOSED' | 'CANCELLED'
export type TicketActivityType =
  | 'CREATED'
  | 'APPROVED'
  | 'ASSIGNED'
  | 'STATUS_CHANGE'
  | 'COMMENT_ADDED'
  | 'ATTACHMENT_ADDED'
  | 'PRIORITY_CHANGE'
  | 'UPDATED'

export interface TicketSubCategoryMaster {
  id: string
  categoryId: string
  name: string
  code?: string | null
  description?: string | null
  isActive: boolean
}

export interface TicketCategoryMaster {
  id: string
  name: string
  code?: string | null
  description?: string | null
  isActive: boolean
  subCategories?: TicketSubCategoryMaster[]
}

/** Today's roster entry for a staff member, shown when assigning a ticket. */
export interface EmployeeShiftInfo {
  /** Scheduled today and the current time falls inside the shift hours. */
  isOnShift: boolean
  isScheduledToday: boolean
  shiftName: string | null
  startTime: string | null
  endTime: string | null
  workingDays: string[]
  areaName: string | null
  slotTimeRange: string | null
  startDate: string | null
  endDate: string | null
}

/**
 * How closely a staff member's posting matches the ticket being assigned.
 * Drives the grouping in the assign modal.
 */
export type EmployeeMatchLevel = 'JOB_CATEGORY' | 'DEPARTMENT' | 'OTHER'

export interface AssignableEmployee {
  id: string
  name: string
  email: string
  initials: string
  totalAssigned: number
  openCount: number
  closedCount: number
  /** Null when the staff member has no roster entry covering today. */
  shift?: EmployeeShiftInfo | null
  /** The department/category the staff member is posted to, not the ticket's. */
  department?: { id: string; name: string } | null
  jobCategory?: { id: string; name: string } | null
  matchLevel?: EmployeeMatchLevel
  /** Set when that posting is outsourced. */
  outsourced?: { agencyName: string | null } | null
}

export type TicketFeedbackRating = 'GOOD' | 'AVERAGE' | 'POOR'

/** One per ticket; re-submitting from the app replaces it. */
export interface TicketFeedback {
  id: string
  rating: TicketFeedbackRating
  comment?: string | null
  /** The photo and voice note sent with the feedback from the resident app */
  attachments?: { photoUrl?: string | null; audioUrl?: string | null } | null
  createdAt: string
  resident?: { id: string; firstName: string; lastName?: string | null } | null
  familyMember?: { id: string; firstName: string; lastName?: string | null; relation?: string | null } | null
}

export interface TicketPropertyRef {
  id: string
  name: string
}

export interface TicketUnitRef {
  id: string
  unitNumber?: string
  unit_number?: string
  blockNumber?: string
  floorNumber?: string
}

export interface TicketResidentRef {
  id: string
  firstName: string
  lastName: string
  phone?: string
  email?: string
  /** The flat the resident lives in now (differs from the ticket's flat after a move). */
  unitId?: string | null
}

export interface TicketUserRef {
  id: string
  email: string
  name?: string
  username?: string
  profile?: { firstName?: string | null; lastName?: string | null } | null
}

export interface TicketDepartmentRef {
  id: string
  name: string
}

export interface TicketJobCategoryRef {
  id: string
  name: string
}

export interface TicketVendorRef {
  id: string
  name: string
  phone?: string
}

export interface TicketAssetRef {
  id: string
  assetTag: string
  serialNumber?: string
}

export interface TicketActivityLog {
  id: string
  ticketId: string
  performedByUserId?: string | null
  performedByName?: string | null
  activityType: TicketActivityType
  fromStatus?: string | null
  toStatus?: string | null
  comment?: string | null
  attachments?: string[] | Record<string, unknown> | null
  createdAt: string
  performedByUser?: TicketUserRef | null
}

export interface TicketCompletionData {
  invoiceNumber?: string | null
  amount?: number | string | null
  invoiceUrl?: string | null
  photos?: string[]
  audioUrl?: string | null
  completedAt?: string | null
  completedByUserId?: string | null
  completedByName?: string | null
  resolutionNotes?: string | null
}

export interface Ticket {
  id: string
  ticketNumber: string
  title: string
  description?: string | null
  category: TicketCategory
  priority: TicketPriority
  status: TicketStatus
  locId: string
  unitId?: string | null
  residentId?: string | null
  familyMemberId?: string | null
  raisedByUserId?: string | null
  departmentId?: string | null
  jobCategoryId?: string | null
  categoryId?: string | null
  subCategoryId?: string | null
  tatOption?: string | null
  customTatDeadline?: string | null
  assignedToUserId?: string | null
  vendorId?: string | null
  assetId?: string | null
  approvedByUserId?: string | null
  approvedAt?: string | null
  dueDate?: string | null
  resolvedAt?: string | null
  closedAt?: string | null
  workStartedAt?: string | null
  workStartedByUserId?: string | null
  completedAt?: string | null
  completedByUserId?: string | null
  invoiceAmount?: number | string | null
  /** On a live resident invoice as a single amount: it can no longer be changed. */
  isInvoiced?: boolean
  /** Billing terms of a Repair & Maintenance or Concierge ticket; null for others. */
  billing?: TicketBillingInfo | null
  /** Its service and material charges; `invoiceAmount` is then what the resident pays of them. */
  charges?: TicketCharge[]
  /** The live invoices those charges are on. */
  invoices?: TicketInvoice[]
  /** What its outsourced person is owed and was paid. */
  settlement?: TicketSettlement | null
  /** Set when the resident escalates the ticket. */
  escalatedAt?: string | null
  escalatedByUserId?: string | null
  escalatedByName?: string | null
  escalationReason?: string | null
  /** Set when an admin verifies the completed work; the ticket is then CLOSED. */
  verifiedAt?: string | null
  verifiedByUserId?: string | null
  verificationNotes?: string | null
  /** Resident's rating of the finished work, left from the resident app. */
  feedback?: TicketFeedback | null
  resolutionNotes?: string | null
  attachments?: string[] | Record<string, unknown> | null
  createdAt: string
  updatedAt: string
  property?: TicketPropertyRef | null
  unit?: TicketUnitRef | null
  resident?: TicketResidentRef | null
  /** Set when a family member raised the ticket from the resident app. */
  familyMember?: { id: string; firstName: string; lastName?: string | null; relation?: string | null } | null
  department?: TicketDepartmentRef | null
  jobCategory?: TicketJobCategoryRef | null
  categoryObj?: TicketCategoryMaster | null
  subCategoryObj?: TicketSubCategoryMaster | null
  assignedToUser?: TicketUserRef | null
  raisedByUser?: TicketUserRef | null
  workStartedByUser?: TicketUserRef | null
  completedByUser?: TicketUserRef | null
  verifiedByUser?: TicketUserRef | null
  /** Closed without completion (status CANCELLED): why, and who closed it. */
  closeReason?: string | null
  closedByUser?: TicketUserRef | null
  vendor?: TicketVendorRef | null
  asset?: TicketAssetRef | null
  activityLogs?: TicketActivityLog[]
  areaType?: 'IN_FLAT' | 'COMMON_AREA' | null
  raisedBy?: string | null
  completedBy?: string | null
  tatUpdatedBy?: string | null
  escalatedBy?: string | null
}

export interface TicketStats {
  total: number
  open: number
  inProgress: number
  closed: number
  overdue: number
}
