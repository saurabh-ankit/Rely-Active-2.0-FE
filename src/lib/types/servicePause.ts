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
}

export interface ServicePause {
  id: string
  residentId: string
  familyMemberId: string | null
  serviceType: PausableServiceType
  sourceId: string
  sourceLabel: string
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
  items: Array<{ serviceType: PausableServiceType; sourceId: string }>
  reason?: string
  expectedResumeDate?: string
}

export interface ServicePauseApiResponse<T> {
  success: boolean
  message?: string
  data: T
}
