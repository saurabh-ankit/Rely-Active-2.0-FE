import {
  ClipboardCheck,
  Dumbbell,
  HeartHandshake,
  PartyPopper,
  Pill,
  ShoppingBag,
  Stethoscope,
  Syringe,
  Utensils,
  type LucideIcon,
} from 'lucide-react'
import type { PausableServiceItem, PausableServiceType, PauseServicesPayload } from '@/lib/types/servicePause'

export const SERVICE_GROUPS: Array<{
  type: PausableServiceType
  label: string
  icon: LucideIcon
  color: string
  note?: string
}> = [
  { type: 'FOOD_PACKAGE', icon: Utensils, color: 'bg-orange-100 text-orange-600', label: 'Food packages' },
  { type: 'MEDICATION', icon: Pill, color: 'bg-blue-100 text-blue-600', label: 'Medication' },
  { type: 'INSULIN', icon: Syringe, color: 'bg-violet-100 text-violet-600', label: 'Insulin' },
  { type: 'CARE_PACKAGE', icon: HeartHandshake, color: 'bg-pink-100 text-pink-600', label: 'Care packages' },
  { type: 'CARE_TASK', icon: ClipboardCheck, color: 'bg-emerald-100 text-emerald-600', label: 'Care tasks' },
  {
    type: 'DOCTOR_APPOINTMENT',
    icon: Stethoscope,
    color: 'bg-cyan-100 text-cyan-700',
    label: 'Upcoming doctor appointments',
    note: 'Held, not cancelled',
  },
  {
    type: 'AMENITY_BOOKING',
    icon: Dumbbell,
    color: 'bg-indigo-100 text-indigo-600',
    label: 'Upcoming amenity bookings',
    note: 'Held, not cancelled',
  },
  {
    type: 'EVENT_REGISTRATION',
    icon: PartyPopper,
    color: 'bg-fuchsia-100 text-fuchsia-600',
    label: 'Upcoming event registrations',
    note: 'Held, not cancelled',
  },
  {
    type: 'FOOD_ORDER',
    icon: ShoppingBag,
    color: 'bg-amber-100 text-amber-700',
    label: 'Upcoming food orders',
    note: 'Held, not cancelled',
  },
]

export const GROUP_LABEL = Object.fromEntries(SERVICE_GROUPS.map((g) => [g.type, g.label])) as Record<
  PausableServiceType,
  string
>

export const GROUP_META = Object.fromEntries(SERVICE_GROUPS.map((g) => [g.type, g])) as Record<
  PausableServiceType,
  (typeof SERVICE_GROUPS)[number]
>

export const itemKey = (item: Pick<PausableServiceItem, 'serviceType' | 'sourceId' | 'timeOfDay'>) =>
  `${item.serviceType}:${item.sourceId}${item.timeOfDay ? `:${item.timeOfDay}` : ''}`

type Pickable = Pick<PausableServiceItem, 'serviceType' | 'sourceId' | 'timeOfDay' | 'timings'>

/** What is ticked for an item: one key per time of day for a medicine, otherwise just the item. */
export const selectionKeys = (item: Pickable): string[] =>
  item.timings?.length ? item.timings.map((t) => `${itemKey(item)}:${t.timeOfDay}`) : [itemKey(item)]

export const allSelectionKeys = (items: Pickable[]): string[] => items.flatMap(selectionKeys)

/** The request items for what is ticked; a medicine names the times of day that were ticked. */
export const toPauseItems = (items: PausableServiceItem[], selected: Set<string>): PauseServicesPayload['items'] =>
  items.flatMap((item) => {
    const ticked = selectionKeys(item).filter((key) => selected.has(key))
    if (ticked.length === 0) return []
    if (!item.timings?.length) return [{ serviceType: item.serviceType, sourceId: item.sourceId }]
    return [
      {
        serviceType: item.serviceType,
        sourceId: item.sourceId,
        timeOfDays: item.timings.filter((t) => selected.has(`${itemKey(item)}:${t.timeOfDay}`)).map((t) => t.timeOfDay),
      },
    ]
  })

export const selectedItemCount = (items: Pickable[], selected: Set<string>): number =>
  items.filter((item) => selectionKeys(item).some((key) => selected.has(key))).length
