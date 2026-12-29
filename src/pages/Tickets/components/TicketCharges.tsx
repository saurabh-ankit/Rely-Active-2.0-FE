import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CreditCard, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { InvoiceStatusBadge } from '@/pages/BillingManagement/components/billingUi'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import {
  createTicketInvoiceAPI,
  getTicketChargeHistoryAPI,
  removeTicketChargeAPI,
} from '@/lib/services/serviceBillingService'
import type { Ticket } from '@/lib/types'
import type { TicketCharge, TicketCharging } from '@/lib/types/serviceBilling'
import { notifyError, notifySuccess } from '@/utils/toast'
import {
  TONES,
  addChargeLabel,
  billedOnClose,
  canInvoiceNow,
  chargeStatus,
  chargeTypeLabel,
  describeChange,
  noChargesText,
  payableInvoice,
  residentPays,
  residentStatus,
  ruleHint,
  rupees,
  settlementStatus,
  usualChargeToCome,
} from '../chargeForm'
import { ChargeDialog, type ChargeAction } from './ChargeLinesEditor'

/** One charge: what it is, what it costs and where it stands. */
export function ChargeRow({
  charge,
  ticket,
  actions,
}: {
  charge: TicketCharge
  ticket: Ticket
  actions?: React.ReactNode
}) {
  const status = chargeStatus(charge, ticket)
  const waived = charge.status === 'WAIVED'
  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-gray-900">
            {charge.adjustsChargeId ? 'Correction: ' : ''}
            {charge.description}
          </p>
          <p className="mt-0.5 text-xs text-gray-600">
            {chargeTypeLabel(charge.chargeType)}
            {!charge.adjustsChargeId && ` · ${charge.quantity} × ${rupees(charge.unitPrice)}`}
            {charge.suppliedByVendor && ' · Supplied by the outsourced person'}
          </p>
        </div>
        <p
          className={cn(
            'shrink-0 text-sm font-semibold tabular-nums',
            waived ? 'text-gray-400 line-through' : 'text-gray-900',
          )}
        >
          {rupees(charge.amount)}
        </p>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', TONES[status.tone])}>{status.label}</span>
        {charge.payer === 'CLIENT' && status.label !== 'Client pays' && (
          <span className="text-xs text-gray-600">Client pays</span>
        )}
        {charge.waiverReason && <span className="text-xs text-gray-600">Reason: {charge.waiverReason}</span>}
        {actions && <div className="ml-auto flex gap-1">{actions}</div>}
      </div>
    </li>
  )
}

const when = (value: string) => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

function ChargeHistory({ ticket, locationId }: { ticket: Ticket; locationId: string | null }) {
  const { data, isLoading, isError } = useQuery({
    // The charges are part of the key, so the list is read again after every change to them.
    queryKey: ['ticket-charge-history', locationId, ticket.id, ticket.charges],
    queryFn: () => getTicketChargeHistoryAPI(locationId, ticket.id),
    placeholderData: (previous, query) => (query?.queryKey[2] === ticket.id ? previous : undefined),
  })
  if (isLoading) return <p className="py-3 text-sm text-gray-500">Loading history…</p>
  if (isError || !data) return <p className="py-3 text-sm text-red-600">Could not load the history.</p>
  if (!data.length) return <p className="py-3 text-sm text-gray-500">No changes yet.</p>
  const ACTIONS = { CREATED: 'added', UPDATED: 'changed', REMOVED: 'removed' } as const
  return (
    <ul className="divide-y divide-gray-100">
      {data.map((item) => (
        <li key={item.changeId} className="py-2.5 text-xs text-gray-600">
          <div className="flex flex-wrap justify-between gap-x-4">
            <p className="font-semibold text-gray-900">
              {item.label} {ACTIONS[item.action]}
            </p>
            <p>
              {item.performedByName}, {when(item.at)}
            </p>
          </div>
          <p className="mt-1 leading-relaxed">{describeChange(item)}</p>
          {item.reason && <p className="mt-1">Reason: {item.reason}</p>}
        </li>
      ))}
    </ul>
  )
}

function StatusRow({ who, status, note }: { who: string; status: ReturnType<typeof residentStatus>; note: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
      <div>
        <p className="text-sm font-semibold text-gray-900">{who}</p>
        <p className="text-xs text-gray-600">{note}</p>
      </div>
      <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', TONES[status.tone])}>{status.label}</span>
    </li>
  )
}

/** A closed ticket at a glance: did the resident pay, was the outsourced person paid, is petty cash made good. */
function PaymentStatus({ ticket }: { ticket: Ticket }) {
  const { charges = [], invoices = [], settlement } = ticket
  const amount = residentPays(charges)
  const bills = invoices.map((i) => i.invoiceNumber).join(', ')
  return (
    <Card className="gap-0 rounded-2xl border-gray-200 p-5 shadow-2xs">
      <h3 className="text-sm font-bold text-gray-900">Payment status</h3>
      <ul className="mt-1 divide-y divide-gray-100">
        <StatusRow
          who="Resident"
          status={residentStatus(ticket)}
          note={amount > 0 ? [`${rupees(amount)} before GST`, bills].filter(Boolean).join(' · ') : 'No charge to them'}
        />
        {settlement && (
          <StatusRow
            who="Outsourced person"
            status={settlementStatus(settlement)}
            note={
              settlement.paidAmount > 0
                ? `${rupees(settlement.paidAmount)} of ${rupees(settlement.payableAmount)} paid`
                : `${rupees(settlement.payableAmount)} to pay from petty cash`
            }
          />
        )}
        {settlement && amount > 0 && (
          <StatusRow
            who="Back into petty cash"
            status={
              settlement.recoveredAmount >= amount
                ? { label: 'Received', tone: 'green' }
                : settlement.recoveredAmount > 0
                  ? { label: 'Partly received', tone: 'blue' }
                  : { label: 'When the resident pays', tone: 'grey' }
            }
            note={`${rupees(settlement.recoveredAmount)} of ${rupees(amount)} from the resident`}
          />
        )}
      </ul>
    </Card>
  )
}

interface Props {
  ticket: Ticket
  locationId: string | null
  canUpdate: boolean
  onChanged: (charging: TicketCharging) => void
  onRecordPayment: (invoiceId: string) => void
}

/** The ticket's service and material charges, and every change an admin can make to them. */
export function TicketCharges({ ticket, locationId, canUpdate, onChanged, onRecordPayment }: Props) {
  const [action, setAction] = useState<ChargeAction | null>(null)
  const [removing, setRemoving] = useState<TicketCharge | null>(null)
  const [isRemoving, setIsRemoving] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [isInvoicing, setIsInvoicing] = useState(false)
  const billingAccess = useResourceAccess(RESOURCE.BILLING_INVOICES)
  const receiptsAccess = useResourceAccess(RESOURCE.BILLING_RECEIPTS)

  const { billing, charges = [], invoices = [] } = ticket
  if (!billing || !ticket.assignedToUserId || ticket.status === 'CANCELLED') return null

  // Billed as one amount: that amount stays as it was invoiced.
  const singleAmount = charges.length === 0 ? Number(ticket.invoiceAmount) || 0 : 0
  const billedSingly = singleAmount > 0 && !!ticket.isInvoiced
  const isClosed = ticket.status === 'CLOSED'
  const waitsForAdmin =
    !!billing.outsourced && ticket.status === 'RESOLVED' && charges.some((c) => c.status === 'DRAFT')
  const hint = ruleHint(billing)
  const toCome = usualChargeToCome(ticket)
  const payable = billingAccess.canView && receiptsAccess.canCreate ? payableInvoice(ticket) : undefined

  const remove = async () => {
    if (!removing) return
    setIsRemoving(true)
    try {
      onChanged(await removeTicketChargeAPI(locationId, ticket.id, removing.id))
      notifySuccess('Charge removed')
      setRemoving(null)
    } catch (err) {
      notifyError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Could not remove the charge',
      )
    } finally {
      setIsRemoving(false)
    }
  }

  const createInvoice = async () => {
    setIsInvoicing(true)
    try {
      onChanged(await createTicketInvoiceAPI(locationId, ticket.id))
      notifySuccess('Invoice created')
    } catch (err) {
      notifyError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Could not create the invoice',
      )
    } finally {
      setIsInvoicing(false)
    }
  }

  const button = (label: string, charge: TicketCharge, onClick: () => void) => (
    <Button
      key={label}
      type="button"
      variant="ghost"
      size="sm"
      aria-label={`${label} ${charge.description}`}
      onClick={onClick}
      className="h-7 px-2 text-xs text-[#005390]"
    >
      {label}
    </Button>
  )

  const actionsFor = (charge: TicketCharge) => {
    if (!canUpdate || charge.status === 'WAIVED') return null
    if (charge.adjustsChargeId) return charge.isInvoiced ? null : button('Remove', charge, () => setRemoving(charge))
    // Everything is decided before closing; after it, only a mistake on a bill can be corrected.
    if (charge.isInvoiced) return button('Correct', charge, () => setAction({ type: 'correct', charge }))
    if (isClosed) return null
    return [
      button('Edit', charge, () => setAction({ type: 'edit', charge })),
      !charge.isFixed &&
        charge.payer === 'RESIDENT' &&
        button('Waive', charge, () => setAction({ type: 'waive', charge })),
      !charge.isFixed && button('Remove', charge, () => setRemoving(charge)),
    ]
  }

  return (
    <>
      {isClosed && (charges.length > 0 || ticket.settlement) && <PaymentStatus ticket={ticket} />}
      <Card className="gap-0 rounded-2xl border-gray-200 p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-gray-900">Charges</h3>
          {canUpdate && !isClosed && !billedSingly && !toCome && (
            <Button type="button" variant="outline" size="sm" onClick={() => setAction({ type: 'add' })}>
              <Plus className="size-4" /> {addChargeLabel(charges)}
            </Button>
          )}
        </div>
        {hint && <p className="mt-1 text-xs text-gray-600">{hint}</p>}
        {canUpdate && !isClosed && !billedSingly && (
          <p className="mt-1 text-xs text-gray-600">
            Add all charges and materials before closing the ticket. They cannot be changed after that.
          </p>
        )}
        {waitsForAdmin && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Check these amounts before Verify &amp; Close. The outsourced person is paid from them.
          </p>
        )}

        {toCome && (
          <p className="mt-3 text-sm text-gray-600">
            The usual service charge of {rupees(toCome)} is added when the work{' '}
            {ticket.workStartedAt ? 'is completed' : 'starts'}.
          </p>
        )}
        {charges.length > 0 ? (
          <>
            <ul className="mt-2 divide-y divide-gray-100">
              {charges.map((charge) => (
                <ChargeRow key={charge.id} charge={charge} ticket={ticket} actions={actionsFor(charge)} />
              ))}
            </ul>
            <div className="flex items-baseline justify-between border-t border-gray-200 pt-3 text-sm">
              <p className="font-semibold text-gray-900">
                Resident pays <span className="text-xs font-normal text-gray-600">before GST</span>
              </p>
              <p className="font-bold tabular-nums text-gray-900">{rupees(residentPays(charges))}</p>
            </div>
          </>
        ) : singleAmount > 0 ? (
          <p className="mt-3 text-sm text-gray-700">
            {rupees(singleAmount)} as a single amount
            {billedSingly
              ? ', already invoiced. It can no longer be changed.'
              : '. Adding a charge turns it into a service charge line.'}
          </p>
        ) : (
          !toCome && <p className="mt-3 text-sm text-gray-600">{noChargesText(ticket)}</p>
        )}

        {billedOnClose(ticket) && residentPays(charges) > 0 && (
          <p className="mt-2 text-xs text-gray-600">
            When this ticket closes, you choose whether the resident pays now or with the monthly bill.
          </p>
        )}
        {canUpdate && canInvoiceNow(ticket) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 px-3 py-2">
            <p className="text-xs text-[#005390]">
              Some charges are not invoiced yet. They go on the next monthly bill.
            </p>
            <Button type="button" size="sm" disabled={isInvoicing} onClick={createInvoice}>
              {isInvoicing ? 'Creating…' : 'Create invoice now'}
            </Button>
          </div>
        )}
        {invoices.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {invoices.map((invoice) => (
              <li key={invoice.id} className="flex flex-wrap items-center gap-2 text-xs">
                {billingAccess.canView ? (
                  <Link
                    to={`/admin/billing-management/invoice/${invoice.unitId}?tab=invoices`}
                    className="font-semibold text-[#005390] hover:underline"
                  >
                    {invoice.invoiceNumber}
                  </Link>
                ) : (
                  <span className="font-semibold text-gray-900">{invoice.invoiceNumber}</span>
                )}
                <InvoiceStatusBadge status={invoice.status} />
                {invoice.id === payable?.id && (
                  <Button type="button" size="sm" className="ml-auto" onClick={() => onRecordPayment(invoice.id)}>
                    <CreditCard className="size-4" /> Record payment
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3">
          <Button
            type="button"
            variant="link"
            size="sm"
            aria-expanded={showHistory}
            onClick={() => setShowHistory(!showHistory)}
            className="h-auto p-0 text-xs text-[#005390]"
          >
            {showHistory ? 'Hide history' : 'Show history'}
          </Button>
          {showHistory && <ChargeHistory ticket={ticket} locationId={locationId} />}
        </div>

        {action && (
          <ChargeDialog
            action={action}
            ticketId={ticket.id}
            locationId={locationId}
            billing={billing}
            charges={charges}
            onClose={() => setAction(null)}
            onChanged={onChanged}
          />
        )}
        <ConfirmDialog
          open={!!removing}
          onOpenChange={(open) => !open && setRemoving(null)}
          title="Remove this charge?"
          description={removing ? `${removing.description}, ${rupees(removing.amount)}` : ''}
          confirmLabel="Remove"
          isPending={isRemoving}
          onConfirm={remove}
        />
      </Card>
    </>
  )
}
