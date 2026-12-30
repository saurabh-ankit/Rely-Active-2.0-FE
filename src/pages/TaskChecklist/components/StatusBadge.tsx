import type { TaskChecklistStatus, TaskOccurrenceStatus } from '@/lib/types/taskChecklist'
import { cn } from '@/lib/utils'
import {
  CHECKLIST_STATUS_LABELS,
  CHECKLIST_STATUS_TONES,
  OCCURRENCE_STATUS_LABELS,
  OCCURRENCE_STATUS_TONES,
} from '../constants'

const PILL =
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] leading-5 font-bold whitespace-nowrap'

export const TaskStatusBadge = ({ status, late }: { status: TaskOccurrenceStatus; late?: boolean | null }) => (
  <span className={cn(PILL, OCCURRENCE_STATUS_TONES[status])}>
    {OCCURRENCE_STATUS_LABELS[status]}
    {status === 'COMPLETED' && late === false ? ' · late' : ''}
  </span>
)

export const ChecklistStatusBadge = ({ status }: { status: TaskChecklistStatus }) => (
  <span className={cn(PILL, CHECKLIST_STATUS_TONES[status])}>{CHECKLIST_STATUS_LABELS[status]}</span>
)
