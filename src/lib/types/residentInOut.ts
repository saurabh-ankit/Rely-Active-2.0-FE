import type { PauseServicesPayload, ServicePause } from './servicePause'

export interface ResidentExit {
  id: string
  outAt: string
  outByName: string | null
  reason: string | null
  expectedReturnDate: string | null
}

export interface ResidentInOutStatus {
  status: 'IN' | 'OUT'
  /** The open exit while the resident is out. */
  current: ResidentExit | null
  /** Services paused by that exit and still paused. */
  pauses: ServicePause[]
}

export interface MarkOutPayload {
  items: PauseServicesPayload['items']
  reason?: string
  expectedReturnDate?: string
}

export interface MarkInPayload {
  pauseIds: string[]
  note?: string
}
