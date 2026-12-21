import { cn } from '@/lib/utils'
import type { MedicalTicketStatus } from '@/lib/services/medicalTicketService'

const STATUS_STYLES: Record<MedicalTicketStatus, string> = {
  OPEN: 'bg-rose-100 text-rose-700 ring-rose-200',
  ASSIGNED: 'bg-amber-100 text-amber-800 ring-amber-200',
  ACKNOWLEDGED: 'bg-sky-100 text-sky-800 ring-sky-200',
  IN_PROGRESS: 'bg-indigo-100 text-indigo-800 ring-indigo-200',
  CLOSED: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
  CANCELLED: 'bg-gray-100 text-gray-600 ring-gray-200',
}

export function EmergencyStatusBadge({ status, label }: { status: MedicalTicketStatus; label: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1',
        STATUS_STYLES[status],
        status === 'OPEN' && 'animate-pulse',
      )}
    >
      {label}
    </span>
  )
}
