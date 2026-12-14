export type PausableServiceType =
  | 'FOOD_PACKAGE'
  | 'MEDICATION'
  | 'INSULIN'
  | 'CARE_PACKAGE'
  | 'CARE_TASK'
  | 'DOCTOR_APPOINTMENT'
  | 'AMENITY_BOOKING'
  | 'EVENT_REGISTRATION'
  | 'FOOD_ORDER'

export interface PausableServiceItem {
  serviceType: PausableServiceType
  sourceId: string
  label: string
  detail: string | null
  familyMemberId: string | null
  familyMemberName: string | null
  /** Medication / insulin: the times of day that can still be paused. */
  timings?: PausableTiming[]
  /** Set on the pauses of a medicine paused for one time of day (mark-in lists pauses as items). */
  timeOfDay?: PauseTimeOfDay | null
}

export type PauseTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night'

export interface PausableTiming {
  timeOfDay: PauseTimeOfDay
  /** "HH:mm" */
  time: string
}

export interface ServicePause {
  id: string
  residentId: string
  familyMemberId: string | null
  serviceType: PausableServiceType
  sourceId: string
  sourceLabel: string
  /** Medication / insulin paused for one time of day; null = the whole item. */
  timeOfDay: PauseTimeOfDay | null
  status: 'PAUSED' | 'RESUMED'
  reason: string | null
  expectedResumeDate: string | null
  pausedAt: string
  pausedBy: string | null
  pausedByName: string | null
  resumedAt: string | null
  resumedBy: string | null
  resumedByName: string | null
}

export interface PauseServicesPayload {
  items: Array<{ serviceType: PausableServiceType; sourceId: string; timeOfDays?: PauseTimeOfDay[] }>
  reason?: string
  expectedResumeDate?: string
}

export interface ServicePauseApiResponse<T> {
  success: boolean
  message?: string
  data: T
}
