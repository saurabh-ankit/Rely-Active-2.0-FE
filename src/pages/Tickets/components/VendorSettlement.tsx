import { useQuery } from '@tanstack/react-query'
import { Banknote } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import { getTicketSettlementAPI } from '@/lib/services/serviceBillingService'
import type { Ticket } from '@/lib/types'
import { cn } from '@/lib/utils'
import { TONES, rupees, commissionLabel, leftToPay, residentPays, settlementStatus } from '../chargeForm'

const Row = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => (
  <div className={cn('flex justify-between gap-4', strong ? 'font-semibold text-gray-900' : 'text-gray-700')}>
    <dt>{label}</dt>
    <dd className="tabular-nums">{rupees(value)}</dd>
  </div>
)

const day = (value: string) => new Date(value).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })

interface Props {
  ticket: Ticket
  locationId: string | null
  onPay: () => void
}

/** What the ticket's outsourced person earns, what they were paid, and what the resident's payments put back. */
export function VendorSettlement({ ticket, locationId, onPay }: Props) {
  const pettyCash = useResourceAccess(RESOURCE.EXPENSES_PETTY_CASH)
  const vendorPayments = useResourceAccess(RESOURCE.EXPENSES_VENDOR_PAYMENTS)
  const settlement = ticket.settlement
  // A reopened ticket is settled again when it closes.
  const isOpen = !!settlement && !settlement.isEstimate && ticket.status === 'CLOSED'
  const canView = pettyCash.canView || vendorPayments.canView

  const { data, isError } = useQuery({
    // The settlement is part of the key, so the payments are read again after every change to it.
    queryKey: ['ticket-settlement', locationId, ticket.id, settlement],
    queryFn: () => getTicketSettlementAPI(locationId, ticket.id),
    enabled: !!settlement && !settlement.isEstimate && canView,
    placeholderData: (previous, query) => (query?.queryKey[2] === ticket.id ? previous : undefined),
  })
  if (!settlement) return null

  const status = settlementStatus(settlement)
  const left = leftToPay(settlement)
  const entries = data?.entries ?? []
  const canPay = isOpen && left > 0 && (pettyCash.canCreate || vendorPayments.canCreate)
  // The person does not wait for the monthly bill: petty cash pays them now and is made good by the resident later.
  const onMonthlyBill = ticket.billing?.billingCycle === 'MONTHLY' && residentPays(ticket.charges ?? []) > 0

  return (
    <Card className="gap-0 rounded-2xl border-gray-200 p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-bold text-gray-900">Payment to outsourced person</h3>
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', TONES[status.tone])}>{status.label}</span>
        </div>
        {canPay && (
          <Button type="button" size="sm" onClick={onPay}>
            <Banknote className="size-4" /> Pay from petty cash
          </Button>
        )}
      </div>

      <dl className="mt-3 space-y-1.5 text-sm">
        <Row label="Service charge" value={settlement.serviceAmount} />
        {settlement.commissionAmount > 0 && (
          <Row label={commissionLabel(settlement)} value={-settlement.commissionAmount} />
        )}
        {settlement.materialAmount > 0 && <Row label="Materials they supplied" value={settlement.materialAmount} />}
        <div className="border-t border-gray-200 pt-1.5">
          <Row label="Owed to them, before GST" value={settlement.payableAmount} strong />
        </div>
        {settlement.paidAmount > 0 && <Row label="Paid" value={settlement.paidAmount} />}
        {settlement.paidAmount > 0 && left !== 0 && (
          <Row label={left > 0 ? 'Left to pay' : 'Overpaid'} value={Math.abs(left)} strong />
        )}
      </dl>
      {canPay && onMonthlyBill && (
        <p className="mt-2 text-xs text-gray-600">
          Pay them now from petty cash. It goes back in when the resident pays the monthly bill.
        </p>
      )}
      {!!data?.pendingAmount && (
        <p className="mt-2 text-xs text-amber-800">
          A payment of {rupees(data.pendingAmount)} is waiting for approval. Nothing is paid until it is approved.
        </p>
      )}
      {left < 0 && (
        <p className="mt-2 text-xs text-amber-800">
          The charges were lowered after they were paid. Get the difference back, then void the payment from their
          statement in Petty Cash &amp; Expenses and record the right amount.
        </p>
      )}
      {settlement.recoveredAmount !== 0 && (
        <p className="mt-2 text-xs text-gray-600">
          {rupees(settlement.recoveredAmount)} of the resident&apos;s payments went back into petty cash.
        </p>
      )}
      {settlement.vendorBillNumber || settlement.vendorBillUrl ? (
        <p className="mt-2 text-xs text-gray-600">
          Their bill{settlement.vendorBillNumber ? `: ${settlement.vendorBillNumber}` : ''}{' '}
          {settlement.vendorBillUrl && (
            <a
              href={settlement.vendorBillUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[#005390] hover:underline"
            >
              View
            </a>
          )}
        </p>
      ) : null}

      {isError && <p className="mt-3 text-xs text-red-600">Could not load the payments.</p>}
      {entries.length > 0 && (
        <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-200">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-2 text-xs text-gray-600">
              <div className="min-w-0">
                <p className="font-semibold text-gray-900">
                  {entry.type === 'PAYMENT'
                    ? 'Paid from petty cash'
                    : entry.amount < 0
                      ? 'Taken out of petty cash after a correction'
                      : 'Resident paid, back into petty cash'}
                </p>
                <p className="break-words">
                  {[
                    day(entry.entryDate),
                    entry.paymentMode === 'CASH' ? 'Cash' : entry.paymentMode,
                    entry.referenceNumber,
                    entry.notes,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className="font-semibold tabular-nums text-gray-900">{rupees(Math.abs(entry.amount))}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
