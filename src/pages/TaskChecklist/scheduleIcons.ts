import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Layers,
  Repeat,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import type { TaskScheduleType } from '@/lib/types/taskChecklist'

export const SCHEDULE_ICONS: Record<TaskScheduleType, LucideIcon> = {
  ONCE: CalendarCheck,
  MULTIPLE_DAILY: Repeat,
  DAILY: Sun,
  WEEKLY: CalendarDays,
  MONTHLY: CalendarRange,
  QUARTERLY: Layers,
  YEARLY: CalendarClock,
}
