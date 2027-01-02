import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'

const formatUrl = (
  template: string,
  locationId: string,
  amenityId: string,
  replacements?: Record<string, string>,
): string => {
  let url = template.replace(':locationId', locationId).replace(':amenityId', amenityId)
  if (replacements) {
    Object.entries(replacements).forEach(([key, value]) => {
      url = url.replace(`:${key}`, value)
    })
  }
  return url
}

export interface AmenitySlotSetup {
  id: string
  propertyAmenityId: string
  openMinutes: number
  closeMinutes: number
  durationMin: number
  capacity: number
  daysOfWeek: number[]
  /** Timed slots, whole days, or overnight stays (check-in at openMinutes, check-out next day). */
  bookingUnit?: 'SLOT' | 'FULL_DAY' | 'NIGHT'
  checkOutMinutes?: number | null
}

export interface AmenitySlotBookingItem {
  id: string
  date: string
  startMinutes: number
  /** The household's resident (the booker, or the family member's resident). */
  residentId: string | null
  /** Set when the booking is for a family member. */
  familyMemberId?: string | null
  bookedBy?: 'RESIDENT' | 'FAMILY_MEMBER'
  /** Name of the person the booking is for. */
  residentName: string
  relation?: string | null
  /** For a family member's booking: the resident they belong to. */
  householdResidentName?: string | null
  floorNumber: number | null
  unitNumber: string | null
  status: 'BOOKED' | 'CANCELLED'
  /** Total captured when booked (unitPrice × unitCount); billed on the resident's flat invoice. Null when free. */
  chargeAmount?: number | null
  unitPrice?: number | null
  /** Slots, days or nights booked. */
  unitCount?: number
  /** Last date occupied, for a multi-day or overnight booking. */
  endDate?: string | null
  /** Overnight stays: the morning the guest leaves. */
  checkOutDate?: string | null
  vehicleId?: string | null
  vehicle?: {
    id: string
    name: string
    vehicleNumber: string
    seatCapacity: number
    isActive: boolean
    driverUserId: string | null
    driver: AmenityVehicleAssigneeItem | null
  } | null
  driverUserId?: string | null
  driver?: AmenityVehicleAssigneeItem | null
}

export type AmenitySlotStatus = 'AVAILABLE' | 'PARTIALLY_BOOKED' | 'BOOKED' | 'BLOCKED' | 'PAST' | 'LEGACY_BOOKED'

export interface AmenitySlotItem {
  startMinutes: number
  startLabel: string
  endMinutes: number
  endLabel: string
  period: 'MORNING' | 'AFTERNOON' | 'EVENING'
  status: AmenitySlotStatus
  capacity: number
  bookedCount: number
  remainingCount: number
  isPast: boolean
  isBlocked: boolean
  blockId: string | null
  bookings: AmenitySlotBookingItem[]
  isLegacy?: boolean
}

export interface AmenitySlotConfigResponse {
  hasSetup: boolean
  config: AmenitySlotSetup | null
  summary?: {
    slotsPerDay: number
    openLabel: string
    closeLabel: string
    durationLabel: string
    capacityLabel: string
  }
  suggestedWindow?: { openMinutes: number; closeMinutes: number } | null
}

export interface AmenitySlotsForDateResponse {
  date: string
  hasSetup: boolean
  dayClosed: boolean
  config?: Omit<AmenitySlotSetup, 'propertyAmenityId'>
  slots: AmenitySlotItem[]
}

export interface UpdateAmenitySlotConfigPayload {
  openMinutes: number
  closeMinutes: number
  durationMin: number
  capacity: number
  daysOfWeek: number[]
  force?: boolean
}

export interface AmenityVehicleItem {
  id: string
  propertyAmenityId: string
  driverUserId: string | null
  driver: AmenityVehicleAssigneeItem | null
  name: string
  vehicleNumber: string
  seatCapacity: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface AmenityVehicleAssigneeItem {
  id: string
  name: string
  employeeCode: string | null
  roleLabel: string | null
}

export interface AmenityVehiclePayload {
  name: string
  vehicleNumber: string
  seatCapacity: number
  driverUserId?: string | null
  isActive?: boolean
}

export interface ImpactedBooking {
  id: string
  date: string
  startMinutes: number
  startLabel: string
  residentId: string
  residentName: string
  floorNumber: number | null
  unitNumber: string | null
}

export const getAmenitySlotConfigAPI = async (
  locationId: string,
  amenityId: string,
): Promise<AmenitySlotConfigResponse> => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.slotConfig, locationId, amenityId)
  const response = await api.get(url)
  return response.data?.data || response.data
}

export const updateAmenitySlotConfigAPI = async (
  locationId: string,
  amenityId: string,
  payload: UpdateAmenitySlotConfigPayload,
): Promise<AmenitySlotConfigResponse & { impactedBookingsCount?: number }> => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.slotConfig, locationId, amenityId)
  const response = await api.put(url, payload)
  return response.data?.data || response.data
}

export const getAmenitySlotsForDateAPI = async (
  locationId: string,
  amenityId: string,
  date: string,
): Promise<AmenitySlotsForDateResponse> => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.slots, locationId, amenityId)
  const response = await api.get(url, { params: { date } })
  return response.data?.data || response.data
}

export const getAmenityVehiclesAPI = async (locationId: string, amenityId: string): Promise<AmenityVehicleItem[]> => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.vehicles, locationId, amenityId)
  const response = await api.get(url)
  const data = response.data?.data || response.data
  if (Array.isArray(data)) return data
  return Array.isArray(data?.vehicles) ? data.vehicles : []
}

export const createAmenityVehicleAPI = async (
  locationId: string,
  amenityId: string,
  payload: AmenityVehiclePayload,
): Promise<AmenityVehicleItem> => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.vehicles, locationId, amenityId)
  const response = await api.post(url, payload)
  return response.data?.data || response.data
}

export const updateAmenityVehicleAPI = async (
  locationId: string,
  amenityId: string,
  vehicleId: string,
  payload: Partial<AmenityVehiclePayload>,
): Promise<AmenityVehicleItem> => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.vehicle, locationId, amenityId, { vehicleId })
  const response = await api.put(url, payload)
  return response.data?.data || response.data
}

export const getAmenityVehicleAssigneesAPI = async (
  locationId: string,
  amenityId: string,
): Promise<AmenityVehicleAssigneeItem[]> => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.vehicleAssignees, locationId, amenityId)
  const response = await api.get(url)
  const data = response.data?.data || response.data
  if (Array.isArray(data)) return data
  return Array.isArray(data?.assignees) ? data.assignees : []
}

export const deleteAmenityVehicleAPI = async (locationId: string, amenityId: string, vehicleId: string) => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.vehicle, locationId, amenityId, { vehicleId })
  const response = await api.delete(url)
  return response.data
}

export const createAmenitySlotBookingAPI = async (
  locationId: string,
  amenityId: string,
  payload: {
    date: string
    /** Timed slots only. */
    startMinutes?: number
    /** Full day: last day booked (inclusive). */
    endDate?: string
    /** Overnight stay: the check-out date. */
    checkOutDate?: string
    /** Exactly one: the resident, or the residing family member the booking is for. */
    residentId?: string
    familyMemberId?: string
    vehicleId?: string | null
    driverUserId?: string | null
    notes?: string
  },
) => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.bookings, locationId, amenityId)
  const response = await api.post(url, payload)
  return response.data
}

/** A resident, or a residing family member, who can be booked for. */
export interface AmenityBookablePerson {
  type: 'RESIDENT' | 'FAMILY_MEMBER'
  residentId: string
  familyMemberId: string | null
  name: string
  relation: string | null
  householdResidentName: string | null
  phone: string | null
  floorNumber: number | null
  unitNumber: string | null
}

export const getAmenityBookablePeopleAPI = async (
  locationId: string,
  amenityId: string,
  search?: string,
): Promise<AmenityBookablePerson[]> => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.bookablePeople, locationId, amenityId)
  const response = await api.get(url, { params: search ? { search } : {} })
  return response.data?.data?.people ?? []
}

export const cancelAmenitySlotBookingAPI = async (locationId: string, amenityId: string, bookingId: string) => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.booking, locationId, amenityId, { bookingId })
  const response = await api.delete(url)
  return response.data
}

export const blockAmenitySlotAPI = async (
  locationId: string,
  amenityId: string,
  payload: { date: string; startMinutes: number; reason?: string },
) => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.blocks, locationId, amenityId)
  const response = await api.post(url, payload)
  return response.data
}

export const unblockAmenitySlotAPI = async (locationId: string, amenityId: string, blockId: string) => {
  const url = formatUrl(API_ENDPOINTS.amenitySlots.block, locationId, amenityId, { blockId })
  const response = await api.delete(url)
  return response.data
}

// ── Booking history ───────────────────────────────────────────────────────────

/** Stored status + date + ride state: active rides are IN_RIDE, past ones are COMPLETED. */
export type BookingHistoryStatus = 'UPCOMING' | 'IN_RIDE' | 'COMPLETED' | 'CANCELLED'

export interface BookingHistoryRow {
  id: string
  amenityId: string
  amenityName: string
  amenityKind?: 'STANDARD' | 'TRANSPORTATION'
  bookingUnit: 'SLOT' | 'FULL_DAY' | 'NIGHT'
  date: string
  /** Last day booked (inclusive). */
  lastDate: string
  /** Overnight stays: the morning the guest leaves. */
  checkOutDate: string | null
  /** e.g. "10:00 AM – 11:00 AM", "All day", "Check-in 11:00 AM, check-out 10:00 AM". */
  timeLabel: string
  unitCount: number
  unitPrice: number | null
  chargeAmount: number | null
  /** Who the booking is for. */
  personName: string
  relation: string | null
  /** The household's resident, when booked for a family member. */
  householdName: string | null
  unitNumber: string | null
  vehicleId: string | null
  vehicleName: string | null
  vehicleNumber: string | null
  driverUserId: string | null
  driverName: string | null
  blockName: string | null
  floorName: string | null
  /** Staff name, or "Resident app". */
  bookedBy: string
  notes: string | null
  status: BookingHistoryStatus
  rideStatus?: 'BOOKED' | 'IN_RIDE' | 'COMPLETED' | 'CANCELLED' | null
  rideStartedAt?: string | null
  rideCompletedAt?: string | null
  rideCompletedBy?: string | null
  createdAt: string
  cancelledAt: string | null
  cancelledBy: string | null
  /** Number the resident reads out at the amenity, e.g. AMN-261216-4K7Q. */
  bookingRef: string | null
  /** Text encoded in the booking's QR code payload. */
  qrCode: string | null
  /** Checked in by Amenities Staff. */
  arrivedAt: string | null
  arrivedBy: string | null
  arrivalMethod: 'QR' | 'MANUAL' | null
}

export interface BookingHistoryResult {
  rows: BookingHistoryRow[]
  total: number
  page: number
  pageSize: number
  /** For the range, amenity and search (status filter left out). */
  summary: {
    total: number
    upcoming: number
    arrived: number
    completed: number
    cancelled: number
    charges: number
  }
}

export interface BookingHistoryParams {
  from: string
  to: string
  status?: BookingHistoryStatus
  search?: string
  page?: number
  pageSize?: number
}

/** All amenities when amenityId is null, else that amenity only. */
export const getAmenityBookingHistoryAPI = async (
  locationId: string,
  amenityId: string | null,
  params: BookingHistoryParams,
): Promise<BookingHistoryResult> => {
  const url = amenityId
    ? formatUrl(API_ENDPOINTS.amenitySlots.bookings, locationId, amenityId)
    : API_ENDPOINTS.amenitySlots.allBookings.replace(':locationId', locationId)
  const response = await api.get(url, { params })
  return response.data?.data || response.data
}

// ── Arrival log (Amenities Staff check-ins) ──────────────────────────────────

export interface AmenityArrivalLogRow {
  id: string
  action: 'ARRIVED' | 'REFUSED'
  method: 'QR' | 'MANUAL'
  reason: string | null
  reasonLabel: string | null
  /** Booking number (or what was typed / scanned when no booking matched). */
  code: string | null
  at: string
  amenityName: string | null
  bookingDate: string | null
  personName: string | null
  unitNumber: string | null
  staffName: string
}

export interface AmenityArrivalLogResult {
  rows: AmenityArrivalLogRow[]
  total: number
  page: number
  pageSize: number
  summary: { arrived: number; refused: number }
}

export interface AmenityArrivalLogParams {
  from: string
  to: string
  action?: 'ARRIVED' | 'REFUSED'
  amenityId?: string
  page?: number
  pageSize?: number
}

export const getAmenityArrivalLogAPI = async (
  locationId: string,
  params: AmenityArrivalLogParams,
): Promise<AmenityArrivalLogResult> => {
  const response = await api.get(API_ENDPOINTS.amenitySlots.arrivals.replace(':locationId', locationId), { params })
  return response.data?.data || response.data
}
