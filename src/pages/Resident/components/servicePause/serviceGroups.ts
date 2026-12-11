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
import type { PausableServiceItem, PausableServiceType } from '@/lib/types/servicePause'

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

export const itemKey = (item: Pick<PausableServiceItem, 'serviceType' | 'sourceId'>) =>
  `${item.serviceType}:${item.sourceId}`
