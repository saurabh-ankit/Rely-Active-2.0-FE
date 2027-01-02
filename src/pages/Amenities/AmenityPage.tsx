import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Clock3, History, IndianRupee, Sparkles } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import PageLoader from '@/components/shared/PageLoader'
import { useLocationContext } from '@/hooks/useLocation'
import { getPropertyByIdAPI } from '@/lib/services/propertyService'
import { getAmenitySlotConfigAPI, type AmenitySlotConfigResponse } from '@/lib/services/amenitySlotService'
import BookingHistoryView from './components/BookingHistoryView'
import ArrivalLogView from './components/ArrivalLogView'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import { cn } from '@/lib/utils'
import SlotManager, { type SlotTab } from './components/SlotManager'

interface PropertyAmenityLite {
  amenityId: string
  name: string
  amenityKind?: 'STANDARD' | 'TRANSPORTATION'
  slotBookable: boolean
  isPayable?: boolean
  price?: number | null
  settings?: unknown
  availableFrom?: string | null
  availableTo?: string | null
}

const TABS: SlotTab[] = ['bookings', 'vehicles', 'setup', 'history']

const readSetting = (settings: unknown, key: string): string | null =>
  settings && typeof settings === 'object' && !Array.isArray(settings)
    ? ((settings as Record<string, unknown>)[key] as string | undefined) || null
    : null

const priceUnit = (unit?: 'SLOT' | 'FULL_DAY' | 'NIGHT') =>
  unit === 'NIGHT' ? 'night' : unit === 'FULL_DAY' ? 'day' : 'slot'

const normalizeAmenityKind = (value: string | null | undefined): 'STANDARD' | 'TRANSPORTATION' =>
  value === 'TRANSPORTATION' ? 'TRANSPORTATION' : 'STANDARD'

/** "Open 10:00 AM to 8:00 PM · 60 min slots", like the amenity card. */
const setupText = (config?: AmenitySlotConfigResponse | null): string | null => {
  const s = config?.hasSetup ? config.summary : null
  if (!s) return null
  const unit = config?.config?.bookingUnit
  if (unit === 'NIGHT') return `Overnight stay · check-in ${s.openLabel}`
  if (unit === 'FULL_DAY') return `Booked by the day · ${s.openLabel} to ${s.closeLabel}`
  return `Open ${s.openLabel} to ${s.closeLabel} · ${s.durationLabel} slots`
}

/**
 * /admin/amenities/bookings: booking history of every amenity at the property.
 * /admin/amenities/:amenityId?tab=bookings|setup|history: one amenity's slot bookings, slot setup and history.
 */
export default function AmenityPage() {
  const { amenityId } = useParams<{ amenityId?: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab') as SlotTab | null
  const tab: SlotTab = tabParam && TABS.includes(tabParam) ? tabParam : 'bookings'
  const setTab = (next: SlotTab) =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        params.set('tab', next)
        return params
      },
      { replace: true },
    )
  const { selectedLocationId, selectedLocationName } = useLocationContext()
  // All-bookings page: the booking history, or (with Arrival log access) Amenities Staff check-ins.
  const canSeeArrivals = useResourceAccess(RESOURCE.AMENITIES_ARRIVALS).canView
  const showArrivals = !amenityId && canSeeArrivals && searchParams.get('view') === 'arrivals'
  const setView = (view: 'bookings' | 'arrivals') =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        if (view === 'arrivals') params.set('view', 'arrivals')
        else params.delete('view')
        return params
      },
      { replace: true },
    )
  // What was loaded, tagged with the property + amenity it belongs to (older loads are ignored)
  const loadKey = `${selectedLocationId}|${amenityId ?? ''}`
  const [loaded, setLoaded] = useState<{
    key: string
    amenities: PropertyAmenityLite[] | null
    slotConfig: AmenitySlotConfigResponse | null
    error: string | null
  } | null>(null)
  const current = loaded?.key === loadKey ? loaded : null
  const amenities = current?.amenities ?? null
  const slotConfig = current?.slotConfig ?? null
  const error = current?.error ?? null

  useEffect(() => {
    if (!selectedLocationId) return
    let mounted = true
    const key = `${selectedLocationId}|${amenityId ?? ''}`
    const load = async () => {
      try {
        const property = await getPropertyByIdAPI(selectedLocationId)
        const list = ((property.propertyAmenities || []) as PropertyAmenityLite[]).map((a) => ({
          amenityId: a.amenityId,
          name: a.name,
          amenityKind: normalizeAmenityKind(a.amenityKind),
          slotBookable: !!a.slotBookable,
          isPayable: !!a.isPayable,
          price: a.price ?? null,
          availableFrom: readSetting(a.settings, 'availableFrom'),
          availableTo: readSetting(a.settings, 'availableTo'),
        }))
        const target = amenityId ? list.find((a) => a.amenityId === amenityId) : null
        const config = target?.slotBookable
          ? await getAmenitySlotConfigAPI(selectedLocationId, target.amenityId).catch(() => null)
          : null
        if (mounted) setLoaded({ key, amenities: list, slotConfig: config, error: null })
      } catch (err) {
        if (mounted)
          setLoaded({
            key,
            amenities: null,
            slotConfig: null,
            error: err instanceof Error ? err.message : 'Failed to load amenities',
          })
      }
    }
    void load()
    return () => {
      mounted = false
    }
  }, [selectedLocationId, amenityId])

  // Saving the slot setup refreshes the header's summary
  const handleConfigUpdated = useCallback(
    (_id: string, config: AmenitySlotConfigResponse) =>
      setLoaded((prev) => (prev ? { ...prev, slotConfig: config } : prev)),
    [],
  )

  const amenity = amenityId ? amenities?.find((a) => a.amenityId === amenityId) : null
  const showVehicleTab = amenity?.amenityKind === 'TRANSPORTATION'
  const bookable = (amenities ?? []).filter((a) => a.slotBookable)
  const setup = setupText(slotConfig)
  const backToAmenities = () => navigate('/admin/amenities')

  const header = amenityId ? (
    <PageHeader
      icon={Sparkles}
      title={amenity?.name ?? 'Amenity'}
      description={
        <span className="flex flex-wrap items-center gap-2">
          {amenity?.slotBookable && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#005390]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#005390]">
              <Clock3 className="h-3 w-3" /> Slot
            </span>
          )}
          {amenity?.isPayable && amenity.price ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <IndianRupee className="h-3 w-3" />
              {amenity.price.toLocaleString('en-IN')} / {priceUnit(slotConfig?.config?.bookingUnit)}
            </span>
          ) : null}
          {setup && <span>{setup}</span>}
        </span>
      }
      onBack={backToAmenities}
      backLabel="Amenities"
    />
  ) : (
    <PageHeader
      icon={History}
      title="Amenity booking history"
      description={`Every amenity booking at ${selectedLocationName || 'this property'}`}
      onBack={backToAmenities}
      backLabel="Amenities"
    />
  )

  let body: React.ReactNode
  if (!selectedLocationId) {
    body = (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
        Select a property to view bookings.
      </div>
    )
  } else if (error) {
    body = <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
  } else if (!amenities) {
    body = <PageLoader isVisible={true} message="Loading..." />
  } else if (amenityId && !amenity) {
    body = (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
        This amenity isn't available at {selectedLocationName || 'this property'}.
      </div>
    )
  } else if (amenity && !amenity.slotBookable && !showVehicleTab) {
    body = (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
        {amenity.name} isn't slot-bookable, so it has no bookings.
      </div>
    )
  } else if (amenity) {
    body = (
      <SlotManager
        key={`${selectedLocationId}-${amenity.amenityId}`}
        amenity={{
          id: amenity.amenityId,
          name: amenity.name,
          amenityKind: amenity.amenityKind,
          slotBookable: amenity.slotBookable,
          isPayable: amenity.isPayable,
          price: amenity.price,
          availableFrom: amenity.availableFrom,
          availableTo: amenity.availableTo,
        }}
        locationId={selectedLocationId}
        onConfigUpdated={handleConfigUpdated}
        tab={tab}
        onTabChange={setTab}
        showVehicleTab={showVehicleTab}
        historyView={<BookingHistoryView locationId={selectedLocationId} amenityId={amenity.amenityId} />}
      />
    )
  } else {
    const amenityOptions = bookable.map((a) => ({ id: a.amenityId, name: a.name }))
    body = (
      <div className="space-y-4">
        {canSeeArrivals && (
          <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-2xs">
            {(
              [
                ['bookings', 'Bookings'],
                ['arrivals', 'Arrival log'],
              ] as const
            ).map(([view, label]) => (
              <button
                key={view}
                type="button"
                onClick={() => setView(view)}
                className={cn(
                  'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                  (view === 'arrivals') === showArrivals ? 'bg-[#005390] text-white' : 'text-gray-600 hover:bg-gray-50',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {showArrivals ? (
          <ArrivalLogView key={selectedLocationId} locationId={selectedLocationId} amenityOptions={amenityOptions} />
        ) : (
          <BookingHistoryView
            // Fresh filters when switching properties
            key={selectedLocationId}
            locationId={selectedLocationId}
            amenityId={null}
            amenityOptions={amenityOptions}
          />
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {header}
      {body}
    </div>
  )
}
