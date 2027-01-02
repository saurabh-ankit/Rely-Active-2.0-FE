import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { TimePicker } from '@/components/ui/time-picker'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, IndianRupee, Loader2, Search, UserRound, X } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  blockAmenitySlotAPI,
  cancelAmenitySlotBookingAPI,
  createAmenitySlotBookingAPI,
  getAmenityVehicleAssigneesAPI,
  getAmenityVehiclesAPI,
  getAmenityBookablePeopleAPI,
  getAmenitySlotConfigAPI,
  getAmenitySlotsForDateAPI,
  type AmenityVehicleAssigneeItem,
  type AmenityVehicleItem,
  type AmenityBookablePerson,
  type AmenitySlotConfigResponse,
  type AmenitySlotBookingItem,
  type AmenitySlotItem,
  type AmenitySlotSetup,
  type AmenitySlotsForDateResponse,
  unblockAmenitySlotAPI,
  updateAmenitySlotConfigAPI,
} from '@/lib/services/amenitySlotService'
import { notifyError, notifySuccess } from '@/utils/toast'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import VehicleManager from './VehicleManager'

const formatRupees = (amount: number) => amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })

const addDaysYmd = (ymd: string, days: number): string => {
  const [y = 0, m = 1, d = 1] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

const daysBetweenYmd = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)

const shortDate = (ymd: string) =>
  new Date(`${ymd}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

/** One key per person: a resident and their family member can each hold a place in a slot. */
const personKey = (p: { residentId: string | null; familyMemberId?: string | null }) =>
  p.familyMemberId ? `F:${p.familyMemberId}` : `R:${p.residentId}`

/** "Daughter of Rahul" under a family member's name. */
const familyLabel = (relation?: string | null, householdName?: string | null): string =>
  ['Family', [relation, householdName].filter(Boolean).join(' of ')].filter(Boolean).join(' · ')

const UNIT_TITLE = { SLOT: 'Timed slots', FULL_DAY: 'Full day', NIGHT: 'Overnight stay' } as const
const DRIVER_AUTO = 'AUTO'
const DRIVER_UNASSIGNED = 'UNASSIGNED'

/** "30 Oct → 2 Nov · 3 nights" for a stay, "30 Oct – 31 Oct · 2 days" for a day range. */
const bookingRangeText = (booking: AmenitySlotBookingItem): string | null => {
  const count = booking.unitCount ?? 1
  if (booking.checkOutDate) {
    return `${shortDate(booking.date)} → ${shortDate(booking.checkOutDate)} · ${count} night${count === 1 ? '' : 's'}`
  }
  if (booking.endDate) return `${shortDate(booking.date)} – ${shortDate(booking.endDate)} · ${count} days`
  return null
}

/** " (night 2 of 3)" on a tile showing a stay or day range on one of its dates. */
const stayNightLabel = (booking: AmenitySlotBookingItem, onDate: string): string => {
  if (!booking.endDate) return ''
  const nth = daysBetweenYmd(booking.date, onDate) + 1
  return ` (${booking.checkOutDate ? 'night' : 'day'} ${nth} of ${booking.unitCount ?? nth})`
}

interface AmenitySummary {
  id: string
  name: string
  amenityKind?: 'STANDARD' | 'TRANSPORTATION'
  slotBookable: boolean
  isPayable?: boolean
  price?: number | null
  availableFrom?: string | null
  availableTo?: string | null
}

interface SlotManagerProps {
  amenity: AmenitySummary | null
  locationId: string
  onConfigUpdated: (amenityId: string, configResponse: AmenitySlotConfigResponse) => void
  tab: SlotTab
  onTabChange: (tab: SlotTab) => void
  showVehicleTab?: boolean
  /** Content of the Booking history tab. */
  historyView: ReactNode
}

export type SlotTab = 'bookings' | 'vehicles' | 'setup' | 'history'

interface SlotConfigDraft {
  openMinutes: number
  closeMinutes: number
  durationMin: number
  capacity: number
  daysOfWeek: number[]
}

const MINUTES_PER_DAY = 24 * 60

const toYmd = (date: Date): string => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const parseTimeToMinutes = (value: string): number | null => {
  const parts = value.split(':').map((part) => Number(part))
  const h = parts[0]
  const m = parts[1]
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return null
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return h * 60 + m
}

const formatMinutesToInput = (minutes: number): string => {
  const safe = Math.max(0, Math.min(minutes, MINUTES_PER_DAY - 1))
  const h = Math.floor(safe / 60)
  const m = safe % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

const formatMinutesAmPm = (minutes: number): string => {
  const safe = Math.max(0, Math.min(minutes, MINUTES_PER_DAY))
  const h = Math.floor(safe / 60)
  const m = safe % 60
  const suffix = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 || 12
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`
}

const setupSummary = (config: AmenitySlotSetup): string => {
  if (config.bookingUnit === 'NIGHT') {
    return `Check-in ${formatMinutesAmPm(config.openMinutes)} · check-out ${formatMinutesAmPm(config.checkOutMinutes ?? 0)} next day`
  }
  const close = config.closeMinutes >= 1440 ? '11:59 PM' : formatMinutesAmPm(config.closeMinutes)
  const hours = `${formatMinutesAmPm(config.openMinutes)} to ${close}`
  return config.bookingUnit === 'FULL_DAY' ? `Whole day, ${hours}` : `${config.durationMin} min slots, ${hours}`
}

const startOfWeekMonday = (date: Date): Date => {
  const day = date.getDay()
  const diff = day === 0 ? -6 : 1 - day
  const next = new Date(date)
  next.setDate(date.getDate() + diff)
  next.setHours(0, 0, 0, 0)
  return next
}

const addDays = (date: Date, days: number): Date => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

const dayMon0 = (date: Date): number => {
  const d = date.getDay()
  return d === 0 ? 6 : d - 1
}

const generateSlotStarts = (openMinutes: number, closeMinutes: number, durationMin: number): number[] => {
  if (closeMinutes <= openMinutes || durationMin <= 0) return []
  const starts: number[] = []
  for (let cursor = openMinutes; cursor + durationMin <= closeMinutes; cursor += durationMin) {
    starts.push(cursor)
  }
  return starts
}

const normalizeDays = (days: number[]): number[] => Array.from(new Set(days)).sort((a, b) => a - b)

const defaultDraft = (): SlotConfigDraft => ({
  openMinutes: 7 * 60,
  closeMinutes: 22 * 60,
  durationMin: 60,
  capacity: 1,
  daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
})

const slotStatusClasses: Record<string, string> = {
  AVAILABLE: 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:border-emerald-400',
  PARTIALLY_BOOKED: 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:border-emerald-400',
  BOOKED: 'bg-amber-50 border-amber-200 text-amber-900 hover:border-amber-300',
  BLOCKED: 'bg-gray-100 border-gray-300 text-gray-600',
  PAST: 'bg-gray-100 border-gray-300 text-gray-500 opacity-70 cursor-not-allowed',
  LEGACY_BOOKED: 'bg-orange-50 border-orange-200 text-orange-900 hover:border-orange-300',
}

const groupedPeriodOrder = ['MORNING', 'AFTERNOON', 'EVENING'] as const
const periodLabel: Record<(typeof groupedPeriodOrder)[number], string> = {
  MORNING: 'Morning',
  AFTERNOON: 'Afternoon',
  EVENING: 'Evening',
}

/** Day-by-day slot bookings, slot setup and booking history of one amenity (on the amenity page). */
export function SlotManager({
  amenity,
  locationId,
  onConfigUpdated,
  tab: requestedTab,
  onTabChange,
  showVehicleTab = false,
  historyView,
}: SlotManagerProps) {
  // Amenities permissions: Bookings (book, cancel, history) and Slots & blocks (setup, blocking).
  const bookingsAccess = useResourceAccess(RESOURCE.AMENITIES_BOOKINGS)
  const slotsAccess = useResourceAccess(RESOURCE.AMENITIES_SLOTS)
  const canBook = bookingsAccess.canCreate
  const canCancel = bookingsAccess.canDelete
  const canBlock = slotsAccess.canCreate
  const canUnblock = slotsAccess.canDelete
  const canSaveSetup = slotsAccess.canUpdate
  const allowedTabs: SlotTab[] = [
    ...(bookingsAccess.canView || slotsAccess.canView ? (['bookings'] as const) : []),
    ...(showVehicleTab && slotsAccess.canView ? (['vehicles'] as const) : []),
    ...(slotsAccess.canView ? (['setup'] as const) : []),
    ...(bookingsAccess.canView ? (['history'] as const) : []),
  ]
  const activeTab: SlotTab = allowedTabs.includes(requestedTab) ? requestedTab : (allowedTabs[0] ?? 'bookings')
  const [configResponse, setConfigResponse] = useState<AmenitySlotConfigResponse | null>(null)
  const [configLoading, setConfigLoading] = useState(false)
  const [slotsResponse, setSlotsResponse] = useState<AmenitySlotsForDateResponse | null>(null)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [draft, setDraft] = useState<SlotConfigDraft>(defaultDraft())
  const [savingConfig, setSavingConfig] = useState(false)

  const today = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])
  const [weekOffset, setWeekOffset] = useState(0)
  const [selectedDate, setSelectedDate] = useState<Date>(today)

  const [activeSlot, setActiveSlot] = useState<AmenitySlotItem | null>(null)
  const [residentQuery, setResidentQuery] = useState('')
  const [residentResults, setResidentResults] = useState<AmenityBookablePerson[]>([])
  const [residentLoading, setResidentLoading] = useState(false)
  /** personKey of the resident or family member chosen. */
  const [selectedPersonKey, setSelectedPersonKey] = useState<string | null>(null)
  const [bookingPending, setBookingPending] = useState(false)
  /** Full day: last day; overnight stay: check-out date. */
  const [rangeEnd, setRangeEnd] = useState('')
  const [vehicles, setVehicles] = useState<AmenityVehicleItem[]>([])
  const [vehicleAssignees, setVehicleAssignees] = useState<AmenityVehicleAssigneeItem[]>([])
  const [loadingTransportOptions, setLoadingTransportOptions] = useState(false)
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('')
  const [selectedDriverChoice, setSelectedDriverChoice] = useState<string>(DRIVER_AUTO)
  const initialLoadKeyRef = useRef<string | null>(null)

  const selectedDateYmd = useMemo(() => toYmd(selectedDate), [selectedDate])
  const transportEnabled = showVehicleTab

  const activeVehicles = useMemo(
    () => vehicles.filter((vehicle) => vehicle.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [vehicles],
  )
  const selectedVehicle = useMemo(
    () => activeVehicles.find((vehicle) => vehicle.id === selectedVehicleId) || null,
    [activeVehicles, selectedVehicleId],
  )
  const driverChoices = useMemo(() => {
    if (!selectedVehicle?.driver) return vehicleAssignees
    if (vehicleAssignees.some((candidate) => candidate.id === selectedVehicle.driver?.id)) return vehicleAssignees
    return [...vehicleAssignees, selectedVehicle.driver]
  }, [selectedVehicle, vehicleAssignees])

  useEffect(() => {
    if (!transportEnabled) {
      const handle = window.setTimeout(() => setSelectedVehicleId(''), 0)
      return () => window.clearTimeout(handle)
    }
    const handle = window.setTimeout(() => {
      setSelectedVehicleId((prev) =>
        activeVehicles.some((vehicle) => vehicle.id === prev) ? prev : activeVehicles[0]?.id || '',
      )
    }, 0)
    return () => window.clearTimeout(handle)
  }, [activeVehicles, transportEnabled])

  const loadConfig = useCallback(
    async (targetAmenityId: string, availableFrom?: string | null, availableTo?: string | null) => {
      setConfigLoading(true)
      try {
        const data = await getAmenitySlotConfigAPI(locationId, targetAmenityId)
        setConfigResponse(data)
        onConfigUpdated(targetAmenityId, data)

        if (data.hasSetup && data.config) {
          setDraft({
            openMinutes: data.config.openMinutes,
            closeMinutes: data.config.closeMinutes,
            durationMin: data.config.durationMin,
            capacity: data.config.capacity,
            daysOfWeek: normalizeDays(data.config.daysOfWeek),
          })
        } else {
          const base = defaultDraft()
          const fallback = data.suggestedWindow
          if (fallback && fallback.closeMinutes > fallback.openMinutes) {
            base.openMinutes = fallback.openMinutes
            base.closeMinutes = fallback.closeMinutes
          } else if (availableFrom && availableTo) {
            const from = parseTimeToMinutes(availableFrom)
            const to = parseTimeToMinutes(availableTo)
            if (from !== null && to !== null && to > from) {
              base.openMinutes = from
              base.closeMinutes = to
            }
          }
          setDraft(base)
        }
      } catch (error) {
        const err = error as { response?: { data?: { message?: string } }; message?: string }
        notifyError(err?.response?.data?.message || err?.message || 'Failed to load slot setup')
      } finally {
        setConfigLoading(false)
      }
    },
    [locationId, onConfigUpdated],
  )

  const loadSlots = useCallback(
    async (targetAmenityId: string, dateYmd: string) => {
      setSlotsLoading(true)
      try {
        const data = await getAmenitySlotsForDateAPI(locationId, targetAmenityId, dateYmd)
        setSlotsResponse(data)
      } catch (error) {
        const err = error as { response?: { data?: { message?: string } }; message?: string }
        notifyError(err?.response?.data?.message || err?.message || 'Failed to load slots')
        setSlotsResponse(null)
      } finally {
        setSlotsLoading(false)
      }
    },
    [locationId],
  )

  useEffect(() => {
    if (!transportEnabled || !amenity) {
      const handle = window.setTimeout(() => {
        setVehicles([])
        setVehicleAssignees([])
      }, 0)
      return () => window.clearTimeout(handle)
    }

    let ignore = false
    const loadTransportOptions = async () => {
      setLoadingTransportOptions(true)
      try {
        const [vehicleRows, assigneeRows] = await Promise.all([
          getAmenityVehiclesAPI(locationId, amenity.id),
          getAmenityVehicleAssigneesAPI(locationId, amenity.id),
        ])
        if (ignore) return
        setVehicles(vehicleRows)
        setVehicleAssignees(assigneeRows)
      } catch (error) {
        if (ignore) return
        const err = error as { response?: { data?: { message?: string } }; message?: string }
        notifyError(err?.response?.data?.message || err?.message || 'Failed to load vehicles and drivers')
        setVehicles([])
        setVehicleAssignees([])
      } finally {
        if (!ignore) setLoadingTransportOptions(false)
      }
    }

    void loadTransportOptions()
    return () => {
      ignore = true
    }
  }, [amenity, locationId, transportEnabled])

  useEffect(() => {
    if (!amenity) return
    const loadKey = `${locationId}:${amenity.id}`
    if (initialLoadKeyRef.current === loadKey) return

    const handle = window.setTimeout(() => {
      initialLoadKeyRef.current = loadKey
      void loadConfig(amenity.id, amenity.availableFrom, amenity.availableTo)
      void loadSlots(amenity.id, toYmd(today))
    }, 0)
    return () => window.clearTimeout(handle)
  }, [amenity, locationId, today, loadConfig, loadSlots])

  useEffect(() => {
    if (!activeSlot) return
    const shouldSearch =
      !activeSlot.isPast &&
      !activeSlot.isBlocked &&
      activeSlot.remainingCount > 0 &&
      (activeSlot.status === 'AVAILABLE' || activeSlot.status === 'PARTIALLY_BOOKED' || activeSlot.status === 'BOOKED')
    if (!shouldSearch) return

    const handle = window.setTimeout(async () => {
      setResidentLoading(true)
      try {
        // Residents and their residing family members.
        const people = await getAmenityBookablePeopleAPI(locationId, amenity?.id ?? '', residentQuery || undefined)
        setResidentResults(people.slice(0, 50))
      } catch {
        setResidentResults([])
      } finally {
        setResidentLoading(false)
      }
    }, 280)

    return () => window.clearTimeout(handle)
  }, [residentQuery, activeSlot, locationId, amenity?.id])

  useEffect(() => {
    if (!activeSlot) return
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setActiveSlot(null)
    }
    window.addEventListener('keydown', onEscape, true)
    return () => window.removeEventListener('keydown', onEscape, true)
  }, [activeSlot])

  const currentConfig: AmenitySlotSetup | null = configResponse?.config || null
  const unit = currentConfig?.bookingUnit ?? 'SLOT'
  // Unit and times are set on the property's amenity once the setup exists; capacity and days stay here.
  const timesLocked = !!configResponse?.hasSetup
  const rangeUnits =
    unit === 'SLOT' || !rangeEnd
      ? 1
      : Math.max(0, daysBetweenYmd(selectedDateYmd, rangeEnd) + (unit === 'FULL_DAY' ? 1 : 0))
  const unitPrice = amenity?.isPayable && amenity.price ? amenity.price : null
  const dayClosedByConfig =
    currentConfig && !currentConfig.daysOfWeek.includes(dayMon0(selectedDate)) && toYmd(selectedDate) >= toYmd(today)

  const weekDays = useMemo(() => {
    const base = addDays(startOfWeekMonday(today), weekOffset * 7)
    return Array.from({ length: 7 }, (_, index) => addDays(base, index))
  }, [today, weekOffset])

  const groupedSlots = useMemo(() => {
    const allSlots = slotsResponse?.slots || []
    return groupedPeriodOrder.map((period) => ({
      period,
      slots: allSlots.filter((slot) => slot.period === period),
    }))
  }, [slotsResponse])

  const statusText = (slot: AmenitySlotItem): string => {
    if (slot.status === 'BLOCKED') return 'Blocked'
    if (slot.status === 'PAST') return 'Past'
    if (slot.status === 'LEGACY_BOOKED') return 'Outside current setup'
    if (slot.status === 'BOOKED') {
      if (slot.capacity === 1 && slot.bookings[0])
        return `${slot.bookings[0].residentName}${stayNightLabel(slot.bookings[0], selectedDateYmd)}`
      return 'Full'
    }
    if (slot.status === 'PARTIALLY_BOOKED') return `${slot.bookedCount} of ${slot.capacity} booked`
    if (slot.capacity > 1 && slot.remainingCount < slot.capacity)
      return `${slot.remainingCount} of ${slot.capacity} left`
    return 'Available'
  }

  // A person can hold only one place in a slot, so those already booked aren't offered again.
  const bookedPersonKeys = new Set(activeSlot?.bookings.map(personKey) ?? [])
  const availableResidents = residentResults.filter((person) => !bookedPersonKeys.has(personKey(person)))
  const selectedPerson = residentResults.find((person) => personKey(person) === selectedPersonKey) || null

  const residentLocationLabel = (floorNumber: number | null, unitNumber: string | null): string => {
    const parts = [floorNumber !== null ? String(floorNumber) : null, unitNumber || null].filter(Boolean)
    return parts.length > 0 ? parts.join(' ') : 'Unit not assigned'
  }

  const openSlotPanel = (slot: AmenitySlotItem) => {
    if (slot.status === 'PAST') return
    setActiveSlot(slot)
    setRangeEnd(unit === 'NIGHT' ? addDaysYmd(selectedDateYmd, 1) : unit === 'FULL_DAY' ? selectedDateYmd : '')
    setSelectedPersonKey(null)
    setResidentQuery('')
    setSelectedVehicleId(activeVehicles[0]?.id || '')
    setSelectedDriverChoice(DRIVER_AUTO)
  }

  const refreshSlots = async () => {
    if (!amenity) return
    await loadSlots(amenity.id, selectedDateYmd)
  }

  const handleBook = async () => {
    if (!amenity || !activeSlot || !selectedPerson) return
    try {
      setBookingPending(true)
      const payload: Parameters<typeof createAmenitySlotBookingAPI>[2] = {
        date: selectedDateYmd,
        // A family member's booking is sent with their id only (the resident's id stays empty).
        ...(selectedPerson.familyMemberId
          ? { familyMemberId: selectedPerson.familyMemberId }
          : { residentId: selectedPerson.residentId }),
        ...(unit === 'SLOT'
          ? { startMinutes: activeSlot.startMinutes }
          : unit === 'NIGHT'
            ? { checkOutDate: rangeEnd }
            : { endDate: rangeEnd }),
      }
      if (transportEnabled) {
        if (!selectedVehicleId) {
          notifyError('Select a vehicle to book this transportation slot')
          return
        }
        payload.vehicleId = selectedVehicleId
        if (selectedDriverChoice === DRIVER_UNASSIGNED) payload.driverUserId = null
        else if (selectedDriverChoice !== DRIVER_AUTO) payload.driverUserId = selectedDriverChoice
      }
      const response = await createAmenitySlotBookingAPI(locationId, amenity.id, payload)
      notifySuccess(response?.message || `Booked ${activeSlot.startLabel}`)
      setActiveSlot(null)
      await refreshSlots()
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string }
      notifyError(err?.response?.data?.message || err?.message || 'Failed to book slot')
      await refreshSlots()
    } finally {
      setBookingPending(false)
    }
  }

  const handleCancelBooking = async (bookingId: string, residentName: string) => {
    if (!amenity) return
    try {
      const response = await cancelAmenitySlotBookingAPI(locationId, amenity.id, bookingId)
      notifySuccess(response?.message || `Cancelled booking for ${residentName}`)
      setActiveSlot(null)
      await refreshSlots()
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string }
      notifyError(err?.response?.data?.message || err?.message || 'Failed to cancel booking')
      await refreshSlots()
    }
  }

  const handleBlock = async () => {
    if (!amenity || !activeSlot) return
    try {
      const response = await blockAmenitySlotAPI(locationId, amenity.id, {
        date: selectedDateYmd,
        startMinutes: activeSlot.startMinutes,
      })
      notifySuccess(response?.message || `Blocked ${activeSlot.startLabel}`)
      setActiveSlot(null)
      await refreshSlots()
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string }
      notifyError(err?.response?.data?.message || err?.message || 'Failed to block slot')
      await refreshSlots()
    }
  }

  const handleUnblock = async () => {
    if (!amenity || !activeSlot?.blockId) return
    try {
      const response = await unblockAmenitySlotAPI(locationId, amenity.id, activeSlot.blockId)
      notifySuccess(response?.message || `Unblocked ${activeSlot.startLabel}`)
      setActiveSlot(null)
      await refreshSlots()
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string }
      notifyError(err?.response?.data?.message || err?.message || 'Failed to unblock slot')
      await refreshSlots()
    }
  }

  const invalidHours = draft.closeMinutes <= draft.openMinutes
  const slotsPerDay = generateSlotStarts(draft.openMinutes, draft.closeMinutes, draft.durationMin).length

  const saveSetup = async () => {
    if (!amenity || invalidHours || draft.daysOfWeek.length === 0) return

    const payload = {
      openMinutes: draft.openMinutes,
      closeMinutes: draft.closeMinutes,
      durationMin: draft.durationMin,
      capacity: draft.capacity,
      daysOfWeek: normalizeDays(draft.daysOfWeek),
      force: false,
    }

    try {
      setSavingConfig(true)
      const data = await updateAmenitySlotConfigAPI(locationId, amenity.id, payload)
      const next = { hasSetup: true, config: data.config || null, summary: data.summary }
      setConfigResponse(next)
      onConfigUpdated(amenity.id, next)
      notifySuccess('Slot setup saved')
      await refreshSlots()
      return
    } catch (error) {
      const err = error as {
        response?: {
          status?: number
          data?: { message?: string; data?: { impactedBookings?: { residentName: string }[] } }
        }
      }

      const impacted = err?.response?.data?.data?.impactedBookings || []
      if (err?.response?.status === 409 && impacted.length > 0) {
        const sample = impacted
          .slice(0, 3)
          .map((item) => item.residentName)
          .join(', ')
        const proceed = window.confirm(
          `${impacted.length} future booking(s) fall outside this setup (${sample}${impacted.length > 3 ? ', ...' : ''}). Save anyway?`,
        )
        if (!proceed) return

        try {
          const forced = await updateAmenitySlotConfigAPI(locationId, amenity.id, { ...payload, force: true })
          const next = { hasSetup: true, config: forced.config || null, summary: forced.summary }
          setConfigResponse(next)
          onConfigUpdated(amenity.id, next)
          notifySuccess('Slot setup saved')
          await refreshSlots()
          return
        } catch (forcedError) {
          const forcedErr = forcedError as { response?: { data?: { message?: string } }; message?: string }
          notifyError(forcedErr?.response?.data?.message || forcedErr?.message || 'Failed to save slot setup')
          return
        }
      }

      notifyError(err?.response?.data?.message || 'Failed to save slot setup')
    } finally {
      setSavingConfig(false)
    }
  }

  const setupView = (
    <div className="flex h-full flex-col">
      <div className="space-y-5 p-4 pb-28">
        {timesLocked && currentConfig ? (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm">
            <p className="font-semibold text-gray-900">{UNIT_TITLE[unit]}</p>
            <p className="mt-0.5 text-gray-600">{setupSummary(currentConfig)}</p>
            {unitPrice ? (
              <p className="mt-0.5 font-semibold text-emerald-700">
                ₹{formatRupees(unitPrice)} per {unit === 'NIGHT' ? 'night' : unit === 'FULL_DAY' ? 'day' : 'slot'}
              </p>
            ) : null}
            <p className="mt-1.5 text-xs text-gray-500">
              Booking type, times and price are set on the property (Property → Edit → Amenities).
            </p>
          </div>
        ) : null}
        <div className={timesLocked ? 'hidden' : undefined}>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Bookable hours</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="slot-open-time" className="mb-1 block text-xs text-gray-500">
                From
              </Label>
              <TimePicker
                id="slot-open-time"
                value={formatMinutesToInput(draft.openMinutes)}
                onChange={(newVal) => {
                  const val = parseTimeToMinutes(newVal)
                  if (val === null) return
                  setDraft((prev) => ({ ...prev, openMinutes: val }))
                }}
              />
            </div>
            <div>
              <Label htmlFor="slot-close-time" className="mb-1 block text-xs text-gray-500">
                To
              </Label>
              <TimePicker
                id="slot-close-time"
                value={formatMinutesToInput(draft.closeMinutes)}
                onChange={(newVal) => {
                  const val = parseTimeToMinutes(newVal)
                  if (val === null) return
                  setDraft((prev) => ({ ...prev, closeMinutes: val }))
                }}
              />
            </div>
          </div>
        </div>

        <div className={timesLocked ? 'hidden' : undefined}>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Slot length</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[30, 45, 60, 90, 120].map((duration) => (
              <Button
                variant="ghost"
                key={duration}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, durationMin: duration }))}
                className={`rounded-full border px-3 py-1.5 h-auto text-xs font-semibold transition-colors ${
                  draft.durationMin === duration
                    ? 'border-[#005390] bg-[#005390] text-white hover:bg-[#005390] hover:text-white'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-[#005390]/40 hover:bg-white'
                }`}
              >
                {duration} min
              </Button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {unit === 'NIGHT'
              ? 'Rooms (stays per night)'
              : unit === 'FULL_DAY'
                ? 'Bookings per day'
                : 'Bookings per slot'}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              type="button"
              className="h-9 w-9 rounded-full border border-gray-200 text-lg"
              onClick={() => setDraft((prev) => ({ ...prev, capacity: Math.max(1, prev.capacity - 1) }))}
              aria-label="Decrease capacity"
            >
              -
            </Button>
            <p className="min-w-8 text-center text-lg font-bold text-gray-900">{draft.capacity}</p>
            <Button
              variant="outline"
              size="icon"
              type="button"
              className="h-9 w-9 rounded-full border border-gray-200 text-lg"
              onClick={() => setDraft((prev) => ({ ...prev, capacity: Math.min(20, prev.capacity + 1) }))}
              aria-label="Increase capacity"
            >
              +
            </Button>
          </div>
          <p className="mt-1 text-xs text-gray-500">Use 1 for a court, more for shared spaces like a gym.</p>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Open on</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((dayLabel, index) => {
              const on = draft.daysOfWeek.includes(index)
              return (
                <Button
                  variant="ghost"
                  key={dayLabel}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      daysOfWeek: on
                        ? prev.daysOfWeek.filter((value) => value !== index)
                        : normalizeDays([...prev.daysOfWeek, index]),
                    }))
                  }
                  className={`rounded-full border px-3 py-1.5 h-auto text-xs font-semibold transition-colors ${
                    on
                      ? 'border-[#005390] bg-[#005390] text-white hover:bg-[#005390] hover:text-white'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-[#005390]/40 hover:bg-white'
                  }`}
                >
                  {dayLabel}
                </Button>
              )
            })}
          </div>
        </div>

        <div className="rounded-lg border border-[#005390]/20 bg-[#005390]/10 px-3 py-2 text-sm font-medium text-[#005390]">
          {timesLocked && currentConfig
            ? `${setupSummary(currentConfig)} · ${draft.capacity} ${unit === 'NIGHT' ? 'room' : 'booking'}${draft.capacity === 1 ? '' : 's'} at a time`
            : invalidHours
              ? 'Closing time must be after opening time'
              : `${slotsPerDay} slots a day · ${formatMinutesAmPm(draft.openMinutes)} to ${formatMinutesAmPm(draft.closeMinutes)}`}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 border-t border-gray-200 bg-white p-4">
        <Button
          type="button"
          className="w-full rounded-xl bg-[#005390] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#005390]/90 disabled:opacity-50"
          onClick={saveSetup}
          disabled={!canSaveSetup || savingConfig || (!timesLocked && invalidHours) || draft.daysOfWeek.length === 0}
          title={canSaveSetup ? undefined : 'You need Edit access to Amenities > Slots & blocks'}
        >
          {savingConfig ? 'Saving...' : 'Save slot setup'}
        </Button>
      </div>
    </div>
  )

  const bookingsView = (
    <div className="relative flex h-full flex-col p-4 pb-40">
      <div className="mb-3 flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          type="button"
          onClick={() => setWeekOffset((prev) => Math.max(0, prev - 1))}
          disabled={weekOffset <= 0}
          className="h-9 w-9 rounded-lg border border-gray-200 text-gray-700 disabled:opacity-40"
          aria-label="Previous week"
        >
          <ChevronLeft className="mx-auto h-4 w-4" />
        </Button>
        <div className="grid flex-1 grid-cols-7 gap-1">
          {weekDays.map((date) => {
            const dateYmd = toYmd(date)
            const isPastDate = dateYmd < toYmd(today)
            const disabledByOpenDays = currentConfig ? !currentConfig.daysOfWeek.includes(dayMon0(date)) : false
            const disabled = isPastDate || disabledByOpenDays
            const selected = dateYmd === selectedDateYmd
            return (
              <Button
                variant="ghost"
                key={dateYmd}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setSelectedDate(date)
                  setActiveSlot(null)
                  if (amenity) void loadSlots(amenity.id, dateYmd)
                }}
                className={`rounded-lg border px-1 py-1 h-auto text-center text-[11px] flex-col items-center justify-center font-normal whitespace-normal ${
                  selected
                    ? 'border-[#005390] bg-[#005390] text-white hover:bg-[#005390] hover:text-white'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-[#005390]/30 hover:bg-white'
                } disabled:opacity-35`}
              >
                <span className="block text-[10px]">{date.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                <span className="block text-sm font-semibold">{date.getDate()}</span>
              </Button>
            )
          })}
        </div>
        <Button
          variant="outline"
          size="icon"
          type="button"
          onClick={() => setWeekOffset((prev) => prev + 1)}
          className="h-9 w-9 rounded-lg border border-gray-200 text-gray-700"
          aria-label="Next week"
        >
          <ChevronRight className="mx-auto h-4 w-4" />
        </Button>
      </div>

      <p className="mb-2 text-sm font-semibold text-gray-900">
        {selectedDate.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </p>

      <div className="mb-3 flex flex-wrap gap-3 text-xs text-gray-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Booked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-gray-400" /> Blocked or past
        </span>
      </div>

      {slotsLoading ? (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : !slotsResponse?.hasSetup ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-500">
          No slots set up yet. Open Slot setup to add hours.
        </div>
      ) : dayClosedByConfig ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-500">
          This amenity is closed on the selected day.
        </div>
      ) : (
        <div className="space-y-3">
          {groupedSlots.map((group) => {
            if (!group.slots.length) return null
            return (
              <div key={group.period}>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {periodLabel[group.period]}
                </p>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                  {group.slots.map((slot) => {
                    const selected =
                      activeSlot?.startMinutes === slot.startMinutes && activeSlot?.status === slot.status
                    return (
                      <Button
                        variant="ghost"
                        key={`${slot.startMinutes}-${slot.status}`}
                        type="button"
                        onClick={() => openSlotPanel(slot)}
                        disabled={slot.status === 'PAST'}
                        className={`rounded-xl border p-2 h-auto text-left flex-col items-start justify-start font-normal whitespace-normal transition ${slotStatusClasses[slot.status]} ${selected ? 'ring-2 ring-[#005390]' : ''}`}
                      >
                        <p className="text-sm font-semibold">
                          {unit === 'NIGHT'
                            ? `Check-in ${slot.startLabel}`
                            : unit === 'FULL_DAY'
                              ? 'Whole day'
                              : slot.startLabel}
                        </p>
                        <p className="mt-1 text-[11px] font-medium opacity-85">{statusText(slot)}</p>
                        {/* A shared slot lists who already holds a place; a single-place slot shows the name above. */}
                        {slot.capacity > 1 && slot.bookings.length > 0 ? (
                          <p className="mt-0.5 w-full truncate text-[11px] text-gray-600">
                            {slot.bookings
                              .map(
                                (booking) =>
                                  `${booking.residentName}${booking.unitNumber ? ` (${booking.unitNumber})` : ''}`,
                              )
                              .join(', ')}
                          </p>
                        ) : null}
                      </Button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div
        className={`absolute inset-x-0 bottom-0 max-h-[72%] overflow-auto border-t border-gray-200 bg-white p-4 shadow-[0_-10px_20px_rgba(0,0,0,0.08)] transition-transform duration-200 ${
          activeSlot ? 'translate-y-0' : 'translate-y-[105%]'
        }`}
      >
        {!activeSlot ? null : activeSlot.status === 'BLOCKED' ? (
          <div className="space-y-3">
            <div>
              <p className="text-base font-semibold text-gray-900">
                {activeSlot.startLabel} to {activeSlot.endLabel}
              </p>
              <p className="text-sm text-gray-500">Blocked, so residents cannot book this slot.</p>
            </div>
            <div className="flex gap-2">
              {canUnblock && (
                <Button
                  type="button"
                  onClick={handleUnblock}
                  className="flex-1 rounded-lg bg-[#005390] px-3 py-2 text-sm font-semibold text-white hover:bg-[#005390]/90"
                >
                  Unblock slot
                </Button>
              )}
              <Button
                variant="outline"
                type="button"
                onClick={() => setActiveSlot(null)}
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700"
              >
                Close
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-base font-semibold text-gray-900">
                  {unit === 'NIGHT'
                    ? `Stay: check-in ${activeSlot.startLabel}, check-out ${activeSlot.endLabel}`
                    : unit === 'FULL_DAY'
                      ? `Book the whole day (${activeSlot.startLabel} to ${activeSlot.endLabel})`
                      : `Book ${activeSlot.startLabel} to ${activeSlot.endLabel}`}
                </p>
                <p className="text-sm text-gray-500">
                  {activeSlot.bookedCount} of {activeSlot.capacity} booked
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon-xs"
                type="button"
                onClick={() => setActiveSlot(null)}
                className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100"
                aria-label="Close slot panel"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {activeSlot.bookings.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Already booked ({activeSlot.bookedCount} of {activeSlot.capacity})
                </p>
                {activeSlot.bookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="flex items-center justify-between rounded-lg border border-gray-200 p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">{booking.residentName}</p>
                      {booking.familyMemberId ? (
                        <p className="truncate text-[11px] font-medium text-violet-700">
                          {familyLabel(booking.relation, booking.householdResidentName)}
                        </p>
                      ) : null}
                      <p className="truncate text-xs text-gray-500">
                        from {residentLocationLabel(booking.floorNumber, booking.unitNumber)}
                      </p>
                      {bookingRangeText(booking) ? (
                        <p className="truncate text-xs text-gray-600">{bookingRangeText(booking)}</p>
                      ) : null}
                      {booking.vehicle ? (
                        <p className="truncate text-xs text-gray-600">
                          Vehicle: {booking.vehicle.name} ({booking.vehicle.vehicleNumber})
                        </p>
                      ) : null}
                      {booking.driver ? (
                        <p className="truncate text-xs text-gray-600">Driver: {booking.driver.name}</p>
                      ) : null}
                      {booking.chargeAmount ? (
                        <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                          ₹{formatRupees(booking.chargeAmount)} · on the flat&apos;s bill
                        </p>
                      ) : null}
                    </div>
                    {/* A paid booking is billed once its slot starts, so it can only be cancelled before then. */}
                    {!canCancel || (booking.chargeAmount && activeSlot.isPast) ? null : (
                      <Button
                        variant="ghost"
                        type="button"
                        onClick={() => void handleCancelBooking(booking.id, booking.residentName)}
                        className="h-auto rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 hover:text-rose-800"
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {canBook &&
              !activeSlot.isPast &&
              !activeSlot.isBlocked &&
              activeSlot.remainingCount > 0 &&
              activeSlot.status !== 'LEGACY_BOOKED' && (
                <>
                  {activeSlot.bookings.length > 0 ? (
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Book for another resident or family member ({activeSlot.remainingCount} left)
                    </p>
                  ) : null}
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <Input
                      type="text"
                      value={residentQuery}
                      onChange={(event) => setResidentQuery(event.target.value)}
                      placeholder="Search by name or flat number"
                      className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#005390] focus:ring-2 focus:ring-[#005390]/20"
                    />
                  </div>

                  <div className="max-h-44 space-y-1 overflow-auto rounded-lg border border-gray-200 p-1.5">
                    {residentLoading ? (
                      <div className="flex items-center justify-center py-3 text-xs text-gray-500">
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Loading residents...
                      </div>
                    ) : availableResidents.length === 0 ? (
                      <div className="py-3 text-center text-xs text-gray-500">No resident or family member found</div>
                    ) : (
                      availableResidents.map((person) => {
                        const key = personKey(person)
                        const selected = selectedPersonKey === key
                        return (
                          <Button
                            variant="ghost"
                            key={key}
                            type="button"
                            onClick={() => setSelectedPersonKey(key)}
                            className={`flex w-full h-auto items-center justify-between rounded-md px-2 py-1.5 text-left text-sm font-normal whitespace-normal ${
                              selected
                                ? 'bg-[#005390]/10 text-[#005390] hover:bg-[#005390]/10 hover:text-[#005390]'
                                : 'hover:bg-gray-50'
                            }`}
                          >
                            <span className="inline-flex min-w-0 items-center gap-2">
                              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#005390]/10 text-[11px] font-bold text-[#005390]">
                                <UserRound className="h-3.5 w-3.5" />
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate">{person.name}</span>
                                {person.familyMemberId ? (
                                  <span className="block truncate text-[11px] font-medium text-violet-700">
                                    {familyLabel(person.relation, person.householdResidentName)}
                                  </span>
                                ) : null}
                              </span>
                            </span>
                            <span className="shrink-0 text-[11px] text-gray-500">
                              {residentLocationLabel(person.floorNumber, person.unitNumber)}
                            </span>
                          </Button>
                        )
                      })
                    )}
                  </div>
                </>
              )}

            {transportEnabled && !activeSlot.isPast && !activeSlot.isBlocked && activeSlot.remainingCount > 0 ? (
              <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
                <div>
                  <Label className="mb-1 block text-xs font-semibold text-gray-600">Vehicle (required)</Label>
                  <Select
                    value={selectedVehicleId}
                    onValueChange={(value) => setSelectedVehicleId(value)}
                    disabled={activeVehicles.length === 0}
                  >
                    <SelectTrigger className="h-9 rounded-lg border-gray-300 bg-white text-sm">
                      <SelectValue
                        placeholder={
                          loadingTransportOptions
                            ? 'Loading vehicles...'
                            : activeVehicles.length > 0
                              ? 'Select vehicle'
                              : 'No active vehicles'
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {activeVehicles.map((vehicle) => (
                        <SelectItem key={vehicle.id} value={vehicle.id}>
                          {vehicle.name} ({vehicle.vehicleNumber})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {activeVehicles.length === 0 ? (
                    <p className="mt-1 text-[11px] text-rose-600">No active vehicles are available for this amenity.</p>
                  ) : null}
                </div>

                <div>
                  <Label className="mb-1 block text-xs font-semibold text-gray-600">Driver (optional override)</Label>
                  <Select
                    value={selectedDriverChoice}
                    onValueChange={(value) => setSelectedDriverChoice(value)}
                    disabled={activeVehicles.length === 0}
                  >
                    <SelectTrigger className="h-9 rounded-lg border-gray-300 bg-white text-sm">
                      <SelectValue
                        placeholder={loadingTransportOptions ? 'Loading drivers...' : 'Use vehicle driver'}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={DRIVER_AUTO}>
                        {selectedVehicle?.driver
                          ? `Use vehicle driver (${selectedVehicle.driver.name})`
                          : 'Use vehicle driver (if assigned)'}
                      </SelectItem>
                      <SelectItem value={DRIVER_UNASSIGNED}>Unassigned</SelectItem>
                      {driverChoices.map((driver) => (
                        <SelectItem key={driver.id} value={driver.id}>
                          {driver.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="mt-1 text-[11px] text-gray-500">
                    Leave as auto to use the selected vehicle&apos;s assigned driver.
                  </p>
                </div>
              </div>
            ) : null}

            {unit !== 'SLOT' && !activeSlot.isPast && !activeSlot.isBlocked && activeSlot.remainingCount > 0 ? (
              <div>
                <Label htmlFor="amenity-range-end" className="mb-1 block text-xs font-semibold text-gray-600">
                  {unit === 'NIGHT' ? 'Check-out date' : 'Last day'}
                </Label>
                <Input
                  id="amenity-range-end"
                  type="date"
                  value={rangeEnd}
                  min={unit === 'NIGHT' ? addDaysYmd(selectedDateYmd, 1) : selectedDateYmd}
                  max={addDaysYmd(selectedDateYmd, unit === 'NIGHT' ? 31 : 30)}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="h-9 rounded-lg text-sm"
                />
                <p className="mt-1 text-xs text-gray-500">
                  {rangeUnits > 0
                    ? `${rangeUnits} ${unit === 'NIGHT' ? 'night' : 'day'}${rangeUnits === 1 ? '' : 's'}`
                    : unit === 'NIGHT'
                      ? 'Check-out must be after the check-in date'
                      : 'The last day cannot be before the first day'}
                </p>
              </div>
            ) : null}

            {unitPrice && !activeSlot.isPast && !activeSlot.isBlocked && rangeUnits > 0 ? (
              <p className="flex items-start gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <IndianRupee className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {rangeUnits > 1
                  ? `${rangeUnits} × ₹${formatRupees(unitPrice)} = ₹${formatRupees(unitPrice * rangeUnits)}`
                  : `₹${formatRupees(unitPrice)}`}{' '}
                will be added to the resident&apos;s flat bill. It can be cancelled free of charge until it starts.
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {canBook &&
              !activeSlot.isPast &&
              !activeSlot.isBlocked &&
              activeSlot.remainingCount > 0 &&
              activeSlot.status !== 'LEGACY_BOOKED' ? (
                <Button
                  type="button"
                  onClick={handleBook}
                  disabled={
                    !selectedPerson || bookingPending || rangeUnits <= 0 || (transportEnabled && !selectedVehicleId)
                  }
                  className="flex-1 rounded-lg bg-[#005390] px-3 py-2 text-sm font-semibold text-white hover:bg-[#005390]/90 disabled:opacity-50"
                >
                  {bookingPending ? 'Booking...' : 'Confirm booking'}
                </Button>
              ) : null}

              {canBlock && !activeSlot.isPast && activeSlot.bookings.length === 0 && !activeSlot.isBlocked ? (
                <Button
                  variant="ghost"
                  type="button"
                  onClick={handleBlock}
                  className="h-auto rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 hover:text-amber-900"
                >
                  Block
                </Button>
              ) : null}

              <Button
                variant="outline"
                type="button"
                onClick={() => setActiveSlot(null)}
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700"
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  const tabs = (
    <Tabs
      value={activeTab}
      onValueChange={(val) => {
        const nextTab = val as SlotTab
        onTabChange(nextTab)
        if (nextTab === 'bookings' && amenity) void loadSlots(amenity.id, selectedDateYmd)
      }}
    >
      <TabsList className="flex w-full sm:w-auto">
        {allowedTabs.includes('bookings') && (
          <TabsTrigger value="bookings" className="gap-1.5">
            Bookings
          </TabsTrigger>
        )}
        {allowedTabs.includes('vehicles') && (
          <TabsTrigger value="vehicles" className="gap-1.5">
            Vehicles
          </TabsTrigger>
        )}
        {allowedTabs.includes('setup') && (
          <TabsTrigger value="setup" className="gap-1.5">
            Slot setup
          </TabsTrigger>
        )}
        {allowedTabs.includes('history') && (
          <TabsTrigger value="history" className="gap-1.5">
            Booking history
          </TabsTrigger>
        )}
      </TabsList>
    </Tabs>
  )

  return (
    <div className="space-y-4">
      {tabs}
      {activeTab === 'history' ? (
        historyView
      ) : activeTab === 'vehicles' ? (
        amenity ? (
          <VehicleManager
            locationId={locationId}
            amenityId={amenity.id}
            canCreate={slotsAccess.canCreate}
            canUpdate={slotsAccess.canUpdate}
            canDelete={slotsAccess.canDelete}
          />
        ) : null
      ) : (
        // Fixed height: the slot and setup panels pin their actions to the bottom
        <Card className="relative h-[calc(100dvh-360px)] min-h-[520px] gap-0 overflow-hidden rounded-2xl border-gray-200 bg-white p-0 shadow-sm">
          {configLoading && !configResponse ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-8 w-44 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
            </div>
          ) : activeTab === 'bookings' ? (
            bookingsView
          ) : (
            setupView
          )}
        </Card>
      )}
    </div>
  )
}

export default SlotManager
