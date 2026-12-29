import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { ResidentDue, ResidentDueStatus } from '@/lib/types/pettyCash'
import { formatCurrencyINR } from '../constants'

const LABELS: Record<ResidentDueStatus, string> = {
  NOT_BILLED: 'Not received, not billed yet',
  BILLED: 'Not received, billed',
  PARTLY_RECEIVED: 'Partly received',
  RECEIVED: 'Received from resident',
}

const STYLES: Record<ResidentDueStatus, string> = {
  NOT_BILLED: 'bg-slate-100 text-slate-700',
  BILLED: 'bg-blue-100 text-blue-700',
  PARTLY_RECEIVED: 'bg-amber-100 text-amber-800',
  RECEIVED: 'bg-emerald-100 text-emerald-700',
}

/** "₹250 to bill", "₹100 of ₹250 billed", "₹125 of ₹250": the money behind the status, without GST. */
const amountText = ({ status, amount, billed, received }: ResidentDue): string => {
  const total = formatCurrencyINR(amount)
  if (status === 'NOT_BILLED') return `${total} to bill`
  if (status === 'PARTLY_RECEIVED') return `${formatCurrencyINR(received)} of ${total}`
  if (status === 'BILLED' && amount - billed > 0.005) return `${formatCurrencyINR(billed)} of ${total} billed`
  return total
}

/** Has the resident been billed for this, and have they paid? */
export const ResidentDueBadge = ({ due }: { due: ResidentDue }) => (
  <Badge className={STYLES[due.status]}>{LABELS[due.status]}</Badge>
)

/** The "Resident payment" cell: the status, the money, and who and which invoice it is about. */
export const ResidentDueCell = ({ due }: { due: ResidentDue | null | undefined }) => {
  if (!due) return <span className="text-gray-400">—</span>
  const who = due.expenses > 1 ? [`${due.expenses} expenses`, ...due.flats] : [...due.flats, ...due.residents]
  return (
    <div className="whitespace-nowrap">
      <ResidentDueBadge due={due} />
      <p className="mt-0.5 text-xs font-medium text-gray-800">{amountText(due)}</p>
      {who.length > 0 && <p className="text-[11px] text-gray-500">{who.join(' · ')}</p>}
      {due.invoices.length > 0 && (
        <p className="text-[11px] text-gray-500">{due.invoices.map((i) => i.invoiceNumber).join(', ')}</p>
      )}
    </div>
  )
}

interface ResidentDueFilterProps {
  value: ResidentDueStatus | 'ALL'
  onChange: (value: ResidentDueStatus | 'ALL') => void
}

export const ResidentDueFilter = ({ value, onChange }: ResidentDueFilterProps) => (
  <Select value={value} onValueChange={(v) => v && onChange(v as ResidentDueStatus | 'ALL')}>
    <SelectTrigger className="w-60" aria-label="Resident payment">
      <SelectValue placeholder="Resident payment" />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="ALL">Resident payment: any</SelectItem>
      {(Object.keys(LABELS) as ResidentDueStatus[]).map((status) => (
        <SelectItem key={status} value={status}>
          {LABELS[status]}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
)
