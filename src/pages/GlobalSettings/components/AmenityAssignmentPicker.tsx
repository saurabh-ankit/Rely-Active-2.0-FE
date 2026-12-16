import { useEffect } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Check, Waves } from 'lucide-react'
import { getPropertyAmenitiesAPI, type PropertyAmenity } from '@/lib/services/amenityService'

/**
 * Amenities Staff: the amenities their Amenities role looks after, from the amenities of the role's
 * properties (grouped by property when there are several). Several staff can look after the same
 * amenity; each staff member sees only theirs in the staff app.
 */

export interface AmenityOption {
  /** property_amenities id (what is saved). */
  id: string
  propertyId: string
  name: string
  slotBookable: boolean
}

interface AmenityAssignmentPickerProps {
  /** The Amenities role's properties. */
  propertyIds: string[]
  properties: Array<{ id: string; property_name: string }>
  /** Chosen property amenity ids (may include ones at properties not listed; they are left alone). */
  value: string[]
  onChange: (next: string[]) => void
  /** Called with every amenity loaded, so the form knows each id's property. */
  onOptionsLoaded?: (options: AmenityOption[]) => void
  roleLabel: string
  error?: string
}

export function AmenityAssignmentPicker({
  propertyIds,
  properties,
  value,
  onChange,
  onOptionsLoaded,
  roleLabel,
  error,
}: AmenityAssignmentPickerProps) {
  // One request per property, cached (re-opening the form or adding a property reuses them).
  const queries = useQueries({
    queries: propertyIds.map((pid) => ({
      queryKey: ['staff-form-property-amenities', pid],
      queryFn: () => getPropertyAmenitiesAPI(pid),
      staleTime: 60_000,
    })),
  })
  const loading = queries.some((q) => q.isLoading)
  const loadError = queries.some((q) => q.isError) ? 'Could not load the amenities. Try again.' : null
  const lists = queries.map((q) => q.data)

  const options: AmenityOption[] = propertyIds.flatMap((pid, i) =>
    (lists[i] || [])
      .filter((a: PropertyAmenity) => a.isActive !== false)
      .map((a: PropertyAmenity) => ({ id: a.id, propertyId: pid, name: a.name, slotBookable: a.slotBookable })),
  )

  // Tell the form each amenity's property (once per change of the list, not per render).
  const optionsKey = options.map((o) => `${o.id}:${o.propertyId}`).join(',')
  useEffect(() => {
    if (options.length) onOptionsLoaded?.(options)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionsKey])

  const selected = new Set(value)
  const toggle = (id: string) => onChange(selected.has(id) ? value.filter((v) => v !== id) : [...value, id])
  const propertyName = (id: string) => properties.find((p) => p.id === id)?.property_name || 'Property'
  const showGroups = propertyIds.length > 1
  const chosenHere = options.filter((o) => selected.has(o.id)).length

  return (
    <div className="mt-5 rounded-2xl border border-[#005390]/15 bg-[#F4F8FC] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold text-gray-900">
            <Waves className="h-4 w-4 text-[#005390]" />
            Assigned amenities
            <span className="text-red-500">*</span>
          </p>
          <p className="mt-0.5 text-[11px] text-gray-500">
            {roleLabel} checks residents in at these amenities only. Several staff can share an amenity.
          </p>
        </div>
        {options.length > 0 && (
          <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#005390] border border-[#005390]/20">
            {chosenHere} of {options.length} selected
          </span>
        )}
      </div>

      {propertyIds.length === 0 ? (
        <p className="mt-3 text-xs text-gray-500">Choose the role&apos;s properties first.</p>
      ) : loading && options.length === 0 ? (
        <p className="mt-3 text-xs text-gray-500">Loading amenities…</p>
      ) : loadError ? (
        <p className="mt-3 text-xs text-red-600">{loadError}</p>
      ) : options.length === 0 ? (
        <p className="mt-3 text-xs text-gray-500">
          These properties have no amenities yet. Add them on the property first.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {propertyIds.map((pid) => {
            const list = options.filter((o) => o.propertyId === pid)
            if (list.length === 0) return null
            const allOn = list.every((o) => selected.has(o.id))
            return (
              <div key={pid}>
                {showGroups && (
                  <div className="mb-1.5 flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                      {propertyName(pid)}
                    </p>
                    <button
                      type="button"
                      className="text-[11px] font-semibold text-[#005390] hover:underline"
                      onClick={() =>
                        onChange(
                          allOn
                            ? value.filter((v) => !list.some((o) => o.id === v))
                            : Array.from(new Set([...value, ...list.map((o) => o.id)])),
                        )
                      }
                    >
                      {allOn ? 'Clear' : 'Select all'}
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {list.map((o) => {
                    const on = selected.has(o.id)
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => toggle(o.id)}
                        aria-pressed={on}
                        title={o.slotBookable ? undefined : 'Not bookable yet: no bookings to check in'}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                          on
                            ? 'border-[#005390] bg-[#005390] text-white'
                            : 'border-gray-200 bg-white text-gray-700 hover:border-[#005390]/40'
                        }`}
                      >
                        {on && <Check className="h-3.5 w-3.5" />}
                        {o.name}
                        {!o.slotBookable && (
                          <span className={on ? 'text-white/70' : 'text-gray-400'}>· not bookable</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
    </div>
  )
}
