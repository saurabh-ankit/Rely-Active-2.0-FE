/** Mirrors Rely-Active-2.0-BE/src/enums/taskChecklist.enum.ts and the task checklist API. */

export type TaskScheduleType = 'ONCE' | 'MULTIPLE_DAILY' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY'
export type TaskChecklistStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED'
export type TaskAssignmentTarget = 'DEPARTMENT' | 'ADMIN' | 'TEAM' | 'USER'
export type TaskCompletionMode = 'EACH' | 'SHARED'
export type TaskOccurrenceStatus =
  'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE' | 'MISSED' | 'CANCELLED' | 'AWAITING_APPROVAL'
export type TaskItemStatus = 'PENDING' | 'DONE' | 'SKIPPED' | 'NOT_APPLICABLE'

export interface TaskScheduleConfig {
  times?: string[]
  dueAfterMinutes?: number
  time?: string
  dueTime?: string
  windowDays?: number
  daysOfWeek?: number[]
  dayOfMonth?: number | 'LAST'
  monthInQuarter?: number
  month?: number
}

export interface TaskPerson {
  id: string
  username?: string | null
  email?: string | null
  profile?: { firstName?: string | null; lastName?: string | null } | null
}

export interface TaskDepartmentRef {
  id: string
  name: string
  code: string
}

export interface TaskChecklistItem {
  id: string
  checklistId: string
  title: string
  description: string | null
  sortOrder: number
  isMandatory: boolean
  requiresEvidence: boolean
  targetCount: number | null
  unitLabel: string | null
}

export interface TaskAssignment {
  id: string
  checklistId: string
  targetType: TaskAssignmentTarget
  departmentId: string | null
  departmentIds?: string[] | null
  userId: string | null
  managerUserId: string | null
  completionMode: TaskCompletionMode
  parentAssignmentId: string | null
  assignedBy: string | null
  department?: TaskDepartmentRef | null
  user?: TaskPerson | null
  manager?: TaskPerson | null
}

/** How a checklist's tasks are going, so the list can say whether the work got done. */
export interface TaskChecklistProgress {
  total: number
  completed: number
  missed: number
  overdue: number
  open: number
  /** The latest round of tasks (one per person it was given to). */
  latest: {
    status: TaskOccurrenceStatus
    scheduledFor: string
    dueAt: string
    completedAt: string | null
    total: number
    completed: number
  } | null
}

export interface TaskChecklist {
  id: string
  locationId: string
  departmentId: string | null
  title: string
  description: string | null
  scheduleType: TaskScheduleType
  scheduleConfig: TaskScheduleConfig | null
  startDate: string
  endDate: string | null
  status: TaskChecklistStatus
  reminderMinutesBefore: number
  department?: TaskDepartmentRef | null
  items?: TaskChecklistItem[]
  assignments?: TaskAssignment[]
  createdAt?: string
  progress?: TaskChecklistProgress | null
  /** A one-time checklist whose task is done: it can no longer be edited, paused or assigned. */
  completed?: boolean
}

export interface TaskEvidencePhoto {
  url: string
  key?: string
  contentType?: string
  size?: number
  originalName?: string
  uploadedAt?: string
}

export interface TaskOccurrenceItem {
  id: string
  occurrenceId: string
  checklistItemId: string
  status: TaskItemStatus
  completedCount: number | null
  remarks: string | null
  attachments: { photos: TaskEvidencePhoto[] } | null
  completedAt: string | null
  /** Who ticked it, when done. */
  completedByUser?: TaskPerson | null
  /** Null until the item is done. */
  approvalStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | null
  reviewedByUser?: TaskPerson | null
  reviewedAt?: string | null
  rejectionReason?: string | null
  /** The signed-in person may approve or reject it. */
  canReview?: boolean
  checklistItem?: TaskChecklistItem
}

export interface TaskOccurrenceLog {
  id: string
  action: string
  fromStatus: string | null
  toStatus: string | null
  note: string | null
  createdAt: string
  performedBy?: TaskPerson | null
}

export interface TaskOccurrence {
  /** What this viewer may do with the task; sent when one task is loaded. */
  canWork?: boolean
  canHandOff?: boolean
  canReopen?: boolean
  /** Everyone on a shared task (one with no single assignee). */
  sharedWith?: string[]
  id: string
  checklistId: string
  assignmentId: string
  locationId: string
  departmentId: string | null
  assigneeUserId: string | null
  /** Set when the assignee handed the task to a colleague: they do the work, the assignee stays accountable. */
  handedOffToUserId?: string | null
  handedOffToUserIds?: string[] | null
  handedOffByUserId?: string | null
  handedOffAt?: string | null
  periodKey: string
  scheduledFor: string
  dueAt: string
  missedAt: string
  status: TaskOccurrenceStatus
  startedAt: string | null
  completedAt: string | null
  completedBy: string | null
  completedOnTime: boolean | null
  remarks: string | null
  checklist?: Pick<TaskChecklist, 'id' | 'title' | 'description' | 'scheduleType' | 'status'>
  department?: TaskDepartmentRef | null
  assignee?: TaskPerson | null
  handedOffTo?: TaskPerson | null
  items?: TaskOccurrenceItem[]
  logs?: TaskOccurrenceLog[]
}

/** A person of the task's department a task can be handed off to. */
export interface TaskHandoffCandidate extends TaskPerson {
  roles: string[]
}

export interface TaskPagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface TaskChecklistPage {
  items: TaskChecklist[]
  pagination: TaskPagination
}

export interface TaskOccurrencePage {
  items: TaskOccurrence[]
  pagination: TaskPagination
}

// ── Input ─────────────────────────────────────────────────────────────────────

export interface TaskChecklistItemInput {
  id?: string
  title: string
  description?: string | null
  isMandatory: boolean
  requiresEvidence: boolean
  targetCount?: number | null
  unitLabel?: string | null
}

export type TaskAssignmentInput =
  | { targetType: 'DEPARTMENT'; departmentId: string; completionMode: TaskCompletionMode }
  | { targetType: 'ADMIN' | 'USER'; userId: string; completionMode: TaskCompletionMode }
  | { targetType: 'TEAM'; managerUserId: string; completionMode: TaskCompletionMode }

export interface TaskChecklistInput {
  title: string
  description?: string | null
  departmentIds?: string[]
  scheduleType: TaskScheduleType
  scheduleConfig: TaskScheduleConfig
  startDate: string
  endDate?: string | null
  reminderMinutesBefore: number
  status: 'DRAFT' | 'ACTIVE'
  items: TaskChecklistItemInput[]
  assignments: TaskAssignmentInput[]
  /** Create at several properties at once. */
  locationIds?: string[]
}

export type TaskStatusFilter = Exclude<TaskOccurrenceStatus, 'CANCELLED'> | 'NONE'

export interface TaskChecklistQueryParams {
  page?: number
  limit?: number
  status?: TaskChecklistStatus
  scheduleType?: TaskScheduleType
  /** How the latest task stands; NONE = no task has opened yet. */
  taskStatus?: TaskStatusFilter
  departmentId?: string
  search?: string
  /** Created on or after / on or before this day (YYYY-MM-DD). */
  taskFrom?: string
  taskTo?: string
}

export interface TaskOccurrenceQueryParams {
  page?: number
  limit?: number
  status?: TaskOccurrenceStatus[]
  bucket?: 'open' | 'history' | 'all'
  from?: string
  to?: string
  /** `scheduled` (default): `from` / `to` mean the opening date. `active`: the task runs on a day between them. */
  dateField?: 'scheduled' | 'active'
  departmentId?: string
  userId?: string
  checklistId?: string
  mine?: boolean
}

/** One of my own tasks of a later day, not created yet. */
export interface MyUpcomingTask {
  id: string
  scheduledFor: string
  dueAt: string
  checklist: { id: string; title: string }
  department: { id: string; name: string } | null
}

/** A task a schedule will create on a later day. */
export interface UpcomingTask {
  id: string
  scheduledFor: string
  dueAt: string
  checklist: { id: string; title: string; scheduleType: TaskScheduleType }
  department: { id: string; name: string } | null
  /** How many tasks will be created: one per person, or one for a shared group. */
  tasks: number
}

export interface TaskItemSubmission {
  id: string
  status: TaskItemStatus
  completedCount?: number | null
  remarks?: string | null
  keepPhotoUrls?: string[]
  /** New photos for this item. */
  photos?: File[]
}

export interface TaskSubmission {
  items: TaskItemSubmission[]
  remarks?: string | null
}

// ── Dashboards ────────────────────────────────────────────────────────────────

export interface TaskStats {
  total: number
  completed: number
  completedOnTime: number
  completedLate: number
  pending: number
  overdue: number
  missed: number
  completionRate: number
  onTimeRate: number
}

export interface TaskDashboardGroup extends TaskStats {
  id: string | null
  name: string
}

export interface TaskAttentionItem {
  id: string
  checklistTitle: string
  departmentName: string | null
  assigneeName: string | null
  status: TaskOccurrenceStatus
  dueAt: string
  locationId: string
}

export interface TaskDashboard {
  range: { from: string; to: string }
  /** The departments the view is limited to (a department admin's own); empty when not limited. */
  departments: Array<{ id: string; name: string }>
  generatedAt: string
  summary: TaskStats
  byDepartment: TaskDashboardGroup[]
  byChecklist: TaskDashboardGroup[]
  byStaff: TaskDashboardGroup[]
  byTeam: TaskDashboardGroup[]
  trend: Array<{ date: string; total: number; completed: number; completionRate: number }>
  attention: TaskAttentionItem[]
}

export interface TaskDashboardParams {
  from?: string
  to?: string
  departmentId?: string
  userId?: string
  /** Super Admin: ALL properties or one property id. */
  scope?: string
}

export type TaskAllocationKind = 'Team' | 'Individual'

export interface TaskAllocationRow extends TaskDashboardGroup {
  kind: TaskAllocationKind
}

export interface TaskAllocationPage {
  items: TaskAllocationRow[]
  pagination: TaskPagination
}

export interface TaskAllocationParams extends TaskDashboardParams {
  page?: number
  limit?: number
  kind?: TaskAllocationKind
  search?: string
}

/** Which departments the signed-in person may create and manage checklists for. */
export interface TaskScope {
  /** Super Admin: every department. */
  all: boolean
  /** Otherwise just these (their own). */
  departments: Array<{ id: string; name: string }>
}
