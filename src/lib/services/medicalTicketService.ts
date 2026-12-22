import { isAxiosError } from 'axios'
import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'

/** Medical emergency tickets (web admin): residents' requests, assigning a doctor or nurse by shift. */

export type MedicalTicketStatus = 'OPEN' | 'ASSIGNED' | 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'CLOSED' | 'CANCELLED'
export type MedicalTicketStatusFilter = 'ACTIVE' | 'UNASSIGNED' | 'CLOSED' | 'CANCELLED' | 'ALL'
export type MedicalAssigneeRole = 'DOCTOR' | 'NURSE'

export interface MedicalTicket {
  id: string
  ticketNumber: string
  status: MedicalTicketStatus
  statusLabel: string
  isActive: boolean
  emergencyType: string
  emergencyLabel: string
  description: string | null
  photos: string[]
  audio: string | null
  residentId: string
  familyMemberId: string | null
  person: {
    name: string
    relation: string | null
    residentName: string | null
    phone: string | null
    gender: string | null
    age: number | null
  }
  unitNumber: string | null
  floorNumber: number | null
  flatLabel: string | null
  raisedByName: string | null
  assignee: {
    id: string
    name: string
    role: MedicalAssigneeRole | null
    roleLabel: string
    phone: string | null
    photoUrl: string | null
  } | null
  assignedAt: string | null
  assignmentInstruction: string | null
  acknowledgedAt: string | null
  workStartedAt: string | null
  closedAt: string | null
  resolutionNotes: string | null
  /** Voice note and photos the doctor or nurse added when closing */
  resolutionPhotos?: string[]
  resolutionAudio?: string | null
  cancelledAt: string | null
  cancelledByName: string | null
  cancelReason: string | null
  feedback: { rating: string; ratingLabel: string; comment: string | null; at: string | null } | null
  canGiveFeedback: boolean
  waitingMinutes: number | null
  createdAt: string | null
  updatedAt: string | null
}

export interface MedicalTicketDetail extends MedicalTicket {
  timeline: Array<{
    id: string
    action: string
    label: string
    fromStatus: string | null
    toStatus: string | null
    by: string | null
    comment: string | null
    at: string | null
  }>
}

export interface MedicalAssignee {
  userId: string
  name: string
  role: MedicalAssigneeRole
  roleLabel: string
  phone: string | null
  photoUrl: string | null
  onShift: boolean
  scheduledToday: boolean
  offToday: boolean
  shiftLabel: string | null
  coversFlat: boolean
  activeTickets: number
}

export interface MedicalTicketListParams {
  status?: MedicalTicketStatusFilter
  search?: string
  page?: number
  limit?: number
}

export interface MedicalTicketListResult {
  tickets: MedicalTicket[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
  summary: { unassigned: number; active: number; closed: number; cancelled: number }
}

/** A failed call, with the server's message (and code, e.g. OFF_SHIFT) for the screen. */
export class MedicalApiError extends Error {
  readonly code: string | null
  readonly status: number | null
  constructor(message: string, code: string | null, status: number | null) {
    super(message)
    this.code = code
    this.status = status
  }
}

const toError = (error: unknown, fallback: string): MedicalApiError => {
  if (isAxiosError(error)) {
    const data = error.response?.data as { message?: string; code?: string } | undefined
    if (!error.response) {
      return new MedicalApiError('No connection to the server. Check your internet and try again.', 'NETWORK', null)
    }
    return new MedicalApiError(data?.message || fallback, data?.code ?? null, error.response.status)
  }
  return new MedicalApiError(fallback, null, null)
}

const url = (template: string, locationId: string, id?: string) =>
  template.replace(':locationId', encodeURIComponent(locationId)).replace(':id', encodeURIComponent(id ?? ''))

async function call<T>(fallback: string, run: () => Promise<{ data: { data?: T } }>): Promise<T> {
  try {
    const res = await run()
    return res.data.data as T
  } catch (error) {
    throw toError(error, fallback)
  }
}

export const getMedicalTicketsAPI = (locationId: string, params: MedicalTicketListParams) =>
  call<MedicalTicketListResult>('Could not load medical emergencies.', () =>
    api.get(url(API_ENDPOINTS.medicalTickets.list, locationId), { params }),
  )

export const getMedicalTicketAlertsAPI = (locationId: string) =>
  call<{ unassigned: MedicalTicket[]; notSeen: MedicalTicket[] }>('Could not check for medical emergencies.', () =>
    api.get(url(API_ENDPOINTS.medicalTickets.alerts, locationId)),
  )

export const getMedicalTicketAPI = async (locationId: string, id: string) =>
  (
    await call<{ ticket: MedicalTicketDetail }>('Could not load this medical emergency.', () =>
      api.get(url(API_ENDPOINTS.medicalTickets.detail, locationId, id)),
    )
  ).ticket

export const getMedicalAssigneesAPI = (locationId: string, id: string) =>
  call<{ assignees: MedicalAssignee[]; onShiftCount: number }>('Could not load the doctors and nurses.', () =>
    api.get(url(API_ENDPOINTS.medicalTickets.assignees, locationId, id)),
  )

export const assignMedicalTicketAPI = async (
  locationId: string,
  id: string,
  body: { assigneeUserId: string; confirmOffShift?: boolean; instruction?: string | null },
): Promise<{ ticket: MedicalTicket; message: string }> => {
  try {
    const res = await api.post(url(API_ENDPOINTS.medicalTickets.assign, locationId, id), body)
    return { ticket: res.data.data.ticket, message: res.data.message }
  } catch (error) {
    throw toError(error, 'Could not assign the ticket.')
  }
}

export const cancelMedicalTicketAPI = async (
  locationId: string,
  id: string,
  reason: string,
): Promise<{ ticket: MedicalTicket; message: string }> => {
  try {
    const res = await api.post(url(API_ENDPOINTS.medicalTickets.cancel, locationId, id), { reason })
    return { ticket: res.data.data.ticket, message: res.data.message }
  } catch (error) {
    throw toError(error, 'Could not cancel the ticket.')
  }
}
