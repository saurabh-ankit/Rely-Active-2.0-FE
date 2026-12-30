import { useState, useEffect } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Ticket } from '@/lib/types'
import { asksHowToPay, residentPays, rupees, type ResidentPaysChoice } from '../chargeForm'
import { ChargeRow } from './TicketCharges'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useQuery } from '@tanstack/react-query'
import { getInvoiceAPI } from '@/lib/services/billingService'
import { RecordPaymentModal } from '@/pages/BillingManagement/components/RecordPaymentModal'
import { notifyError } from '@/utils/toast'

interface PaysChoiceProps {
  value: ResidentPaysChoice
  onChange: (value: ResidentPaysChoice) => void
  /** The outsourced person who is paid from petty cash; null for in-house work. */
  payee: string | null
}

/** Asked when a pay-per-job ticket closes. */
export function PaysChoice({ value, onChange, payee }: PaysChoiceProps) {
  const options = [
    {
      key: 'NOW',
      label: 'Resident pays now',
      hint: 'They get a separate bill. You can record the payment next.',
    },
    payee
      ? {
          key: 'MONTHLY',
          label: 'Pay from petty cash, add to monthly bill',
          hint: `${payee} is paid from the department’s petty cash. It goes back in when the resident pays the monthly bill.`,
        }
      : { key: 'MONTHLY', label: 'Add to monthly bill', hint: 'No separate bill. It goes on their next monthly bill.' },
  ]
  return (
    <div className="space-y-2">
      <p id="pays-choice" className="text-sm font-semibold text-gray-900">
        How does the resident pay?
      </p>
      <RadioGroup
        aria-labelledby="pays-choice"
        value={value}
        onValueChange={(next) => onChange(next as ResidentPaysChoice)}
        className="gap-2"
      >
        {options.map((o) => (
          <Label
            key={o.key}
            className="items-start gap-2.5 rounded-xl border border-gray-200 p-3 has-data-checked:border-primary has-data-checked:bg-primary/5"
          >
            <RadioGroupItem value={o.key} aria-labelledby={`pays-${o.key}`} aria-describedby={`pays-${o.key}-hint`} />
            <span className="space-y-1">
              <span id={`pays-${o.key}`} className="block text-sm leading-tight font-semibold text-gray-900">
                {o.label}
              </span>
              <span id={`pays-${o.key}-hint`} className="block text-xs leading-snug font-normal text-gray-600">
                {o.hint}
              </span>
            </span>
          </Label>
        ))}
      </RadioGroup>
    </div>
  )
}

interface Props {
  ticket: Ticket
  assigneeName: string
  verifying: boolean
  onClose: () => void
  onConfirm: (choice: ResidentPaysChoice) => void
}

/** Verify & Close for work whose amounts still need an admin: they are confirmed as shown. */
export function VerifyChargesDialog({ ticket, assigneeName, verifying, onClose, onConfirm }: Props) {
  const charges = ticket.charges ?? []
  const [choice, setChoice] = useState<ResidentPaysChoice>('NOW')
  return (
    <Dialog open onOpenChange={(open) => !open && !verifying && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Confirm the charges</DialogTitle>
          <DialogDescription>
            {ticket.billing?.outsourced
              ? charges.length
                ? `${assigneeName} is outsourced and is paid from these amounts. To change one, cancel and edit it on the ticket.`
                : `${assigneeName} is outsourced, but this ticket has no charges, so there is nothing to pay them for. To add one, cancel and use Add charge.`
              : 'Closing the ticket confirms these amounts.'}
          </DialogDescription>
        </DialogHeader>
        {charges.length > 0 && (
          <>
            <ul className="divide-y divide-gray-100">
              {charges.map((charge) => (
                <ChargeRow key={charge.id} charge={charge} ticket={ticket} />
              ))}
            </ul>
            <div className="flex items-baseline justify-between border-t border-gray-200 pt-3 text-sm">
              <p className="font-semibold text-gray-900">
                Resident pays <span className="text-xs font-normal text-gray-600">before GST</span>
              </p>
              <p className="font-bold tabular-nums text-gray-900">{rupees(residentPays(charges))}</p>
            </div>
            {ticket.settlement && (
              <div className="flex items-baseline justify-between text-sm">
                <p className="font-semibold text-gray-900">
                  {assigneeName} gets{' '}
                  {ticket.settlement.commissionAmount > 0 && (
                    <span className="text-xs font-normal text-gray-600">
                      after {rupees(ticket.settlement.commissionAmount)} commission
                    </span>
                  )}
                </p>
                <p className="font-bold tabular-nums text-gray-900">{rupees(ticket.settlement.payableAmount)}</p>
              </div>
            )}
            {asksHowToPay(ticket, residentPays(charges)) && (
              <PaysChoice
                value={choice}
                onChange={setChoice}
                payee={ticket.settlement?.payableAmount ? assigneeName : null}
              />
            )}
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={verifying} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={verifying} onClick={() => onConfirm(choice)}>
            <ShieldCheck className="size-4" />
            {verifying ? 'Closing…' : 'Confirm & close ticket'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface ResidentPaymentProps {
  invoiceId: string
  locationId: string | null
  /** Also called after a payment, so read the ticket again. */
  onClose: () => void
}

/** Records the resident's payment of a ticket's own bill, with the same window as Billing. Mount it only while open. */
export function ResidentPaymentDialog({ invoiceId, locationId, onClose }: ResidentPaymentProps) {
  const { data, isError } = useQuery({
    queryKey: ['ticket-invoice', locationId, invoiceId],
    queryFn: () => getInvoiceAPI(locationId, invoiceId),
    // What is left to pay moves with every payment: never start from an old one.
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  useEffect(() => {
    if (!isError) return
    notifyError('Could not load the bill. Try Record payment on the ticket again.')
    onClose()
  }, [isError, onClose])
  if (!data) return null
  return <RecordPaymentModal key={data.id} invoice={data} onOpenChange={(open) => !open && onClose()} />
}
