import { useState } from 'react'
import { useVendorAccounts, useVendorStatement } from '@/hooks/react-query/serviceBilling'
import { useUserStore } from '@/lib/stores/userStore'
import { presetRange, DATE_PRESETS, matchingPreset, type DatePreset } from '@/pages/Reports/dateRange'
import PayDialog from '../pay/PayDialog'
import { ArrowLeft, Banknote, Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { exportVendorStatementAPI, type DateRange, voidVendorPaymentAPI } from '@/lib/services/serviceBillingService'
import type { StatementRow } from '@/lib/types/serviceBilling'
import { cn } from '@/lib/utils'
import { rupees } from '@/pages/Tickets/chargeForm'
import { notifyError, notifySuccess } from '@/utils/toast'
import { formatDateDisplay } from '../../constants'
import { DatePicker } from '@/components/ui/date-picker'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { SaveButton } from '@/components/common/SaveButton'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useRefreshVendorPayments } from '@/hooks/react-query/vendorPayment'

export interface OutsourcedPerson {
  vendorUserId: string
  name: string
}

interface OutsourcedAccountProps {
  locationId: string
  person: OutsourcedPerson
  canPay: boolean
  canVoid: boolean
  onBack: () => void
}

/** One outsourced person's statement, opened from the vendor payments register, with paying and voiding. */
export default function OutsourcedAccount({ locationId, person, canPay, canVoid, onBack }: OutsourcedAccountProps) {
  const [range, setRange] = useState(() => {
    const [from, to] = presetRange('thisMonth')
    return { from, to }
  })
  const [paying, setPaying] = useState(false)
  const { data } = useVendorAccounts(range, null)
  // Nobody pays themselves (or undoes their own payment), and there has to be something to pay.
  const isMe = useUserStore((s) => s.user?.id) === person.vendorUserId
  const hasDue = !!data?.people.some((p) => p.vendorUserId === person.vendorUserId && p.dueTickets > 0)

  return (
    <>
      <VendorStatementView
        locationId={locationId}
        person={person}
        range={range}
        onRangeChange={setRange}
        canPay={canPay && !isMe && hasDue}
        canVoid={canVoid && !isMe}
        onPay={() => setPaying(true)}
        onBack={onBack}
      />
      {paying && (
        <PayDialog locationId={locationId} target={{ kind: 'STAFF', ...person }} onClose={() => setPaying(false)} />
      )}
    </>
  )
}

interface VendorStatementViewProps {
  locationId: string
  person: { vendorUserId: string; name: string }
  range: DateRange
  onRangeChange: (range: DateRange) => void
  canPay: boolean
  canVoid: boolean
  onPay: () => void
  onBack: () => void
}

const TicketLink = ({ ticket }: { ticket: StatementRow['tickets'][number] }) => (
  <Link to={`/admin/tickets?ticketId=${ticket.id}`} className="font-medium text-[#005390] hover:underline">
    {ticket.ticketNumber}
  </Link>
)

/** How a ticket's amount was worked out, or what a payment covered. */
function Particulars({ row }: { row: StatementRow }) {
  if (row.type === 'WORK') {
    const parts = [
      row.serviceAmount ? `Service ${rupees(row.serviceAmount)}` : null,
      row.commissionAmount ? `less ${rupees(row.commissionAmount)} commission` : null,
      row.materialAmount ? `materials ${rupees(row.materialAmount)}` : null,
    ].filter(Boolean)
    const ticket = row.tickets[0]!
    return (
      <>
        <p className="text-gray-900">{ticket.title}</p>
        <p className="text-xs text-gray-500">
          <TicketLink ticket={ticket} /> · {parts.join(', ')}
        </p>
      </>
    )
  }
  const details = [row.paymentMode === 'UPI' ? 'UPI' : 'Cash', row.referenceNumber, row.notes].filter(Boolean)
  return (
    <>
      <p className="text-gray-900">Paid · {details.join(' · ')}</p>
      <p className="text-xs text-gray-500">
        {row.tickets.map((ticket, i) => (
          <span key={ticket.id}>
            {i > 0 && ', '}
            <TicketLink ticket={ticket} />
          </span>
        ))}
      </p>
    </>
  )
}

const Amount = ({ value, className }: { value: number; className?: string }) => (
  <TableCell className={cn('whitespace-nowrap text-right tabular-nums', className)}>
    {value === 0 ? '—' : rupees(value)}
  </TableCell>
)

/** One outsourced person's account: work earned and payments made, with the balance after each. */
function VendorStatementView(props: VendorStatementViewProps) {
  const { locationId, person, range, onRangeChange, canPay, canVoid, onPay, onBack } = props
  const { data, isError, isPlaceholderData, refetch } = useVendorStatement(person.vendorUserId, range)
  const [voiding, setVoiding] = useState<StatementRow | null>(null)
  const [exporting, setExporting] = useState(false)

  const download = async () => {
    setExporting(true)
    try {
      const url = URL.createObjectURL(await exportVendorStatementAPI(locationId, person.vendorUserId, range))
      const link = document.createElement('a')
      link.href = url
      link.download = `Statement ${person.name} ${range.from} to ${range.to}.xlsx`
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      notifyError('Could not export the statement')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Button type="button" variant="ghost" size="sm" onClick={onBack} className="-ml-2 mb-1">
            <ArrowLeft className="mr-1 h-4 w-4" /> Expenses
          </Button>
          <h3 className="text-base font-semibold text-slate-900">{person.name}</h3>
          {data?.vendor.agencyName && <p className="text-sm text-gray-500">{data.vendor.agencyName}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={exporting || !data}
            onClick={() => void download()}
          >
            <Download className="mr-1.5 h-4 w-4" />
            {exporting ? 'Exporting...' : 'Export XLSX'}
          </Button>
          {canPay && (
            <Button type="button" size="sm" onClick={onPay}>
              <Banknote className="mr-1.5 h-4 w-4" /> Pay
            </Button>
          )}
        </div>
      </div>
      <PeriodPicker range={range} onChange={onRangeChange} />

      {isError ? (
        <div className="space-y-3 text-sm">
          <p className="text-red-600">Could not load the statement.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <p className="py-6 text-sm text-gray-500">Loading…</p>
      ) : (
        <div className={cn('rounded-xl border border-gray-200', isPlaceholderData && 'opacity-60')}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Particulars</TableHead>
                <TableHead className="text-right">Earned</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Balance owed</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow className="bg-gray-50 text-gray-700">
                <TableCell className="whitespace-nowrap">{formatDateDisplay(range.from)}</TableCell>
                <TableCell>Opening balance</TableCell>
                <TableCell />
                <TableCell />
                <TableCell className="whitespace-nowrap text-right tabular-nums">{rupees(data.opening)}</TableCell>
                <TableCell />
              </TableRow>
              {data.rows.map((row) => (
                <TableRow key={`${row.type}-${row.id}`}>
                  <TableCell className="whitespace-nowrap align-top">{formatDateDisplay(row.day)}</TableCell>
                  <TableCell className="min-w-56 max-w-md whitespace-normal align-top">
                    <Particulars row={row} />
                  </TableCell>
                  <Amount value={row.earned} className="align-top" />
                  <Amount value={row.paid} className={cn('align-top', row.paid > 0 && 'text-emerald-700')} />
                  <TableCell className="whitespace-nowrap text-right align-top font-medium tabular-nums">
                    {rupees(row.balance)}
                  </TableCell>
                  <TableCell className="text-right align-top">
                    {row.type === 'PAYMENT' && canVoid && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Void payment of ${rupees(row.paid)}`}
                        onClick={() => setVoiding(row)}
                        className="h-7 px-2 text-xs text-red-600 hover:text-red-700"
                      >
                        Void
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {data.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-gray-500">
                    No work or payments in these dates
                  </TableCell>
                </TableRow>
              )}
              <TableRow className="bg-gray-50 font-semibold text-gray-900">
                <TableCell className="whitespace-nowrap">{formatDateDisplay(range.to)}</TableCell>
                <TableCell>Closing balance</TableCell>
                <Amount value={data.earned} />
                <Amount value={data.paid} />
                <TableCell className="whitespace-nowrap text-right tabular-nums">{rupees(data.closing)}</TableCell>
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </div>
      )}
      <p className="text-xs text-gray-500">
        Amounts are before GST. Work counts on the day the ticket was closed.
        {data && data.closing < 0 && ' A balance below zero means they were paid more than they earned.'}
      </p>

      {voiding && (
        <VoidVendorPaymentDialog
          locationId={locationId}
          vendorUserId={person.vendorUserId}
          payment={voiding}
          onClose={() => setVoiding(null)}
        />
      )}
    </div>
  )
}

interface PeriodPickerProps {
  range: DateRange
  onChange: (range: DateRange) => void
}

/** A quick pick or any two days. A day past the other one moves it along, so the range is always valid. */
function PeriodPicker({ range: { from, to }, onChange }: PeriodPickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect
        aria-label="Period"
        value={matchingPreset(from, to) ?? 'custom'}
        onChange={(e) => {
          if (e.target.value === 'custom') return
          const [start, end] = presetRange(e.target.value as DatePreset)
          onChange({ from: start, to: end })
        }}
      >
        {DATE_PRESETS.map((p) => (
          <NativeSelectOption key={p.value} value={p.value}>
            {p.label}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value="custom" disabled>
          Custom dates
        </NativeSelectOption>
      </NativeSelect>
      <DatePicker
        value={from}
        onChange={(day) => day && onChange({ from: day, to: day > to ? day : to })}
        maxDate={new Date()}
        clearable={false}
        aria-label="From date"
        className="w-[140px]"
      />
      <DatePicker
        value={to}
        onChange={(day) => day && onChange({ from: day < from ? day : from, to: day })}
        maxDate={new Date()}
        clearable={false}
        aria-label="To date"
        className="w-[140px]"
      />
    </div>
  )
}

interface VoidVendorPaymentDialogProps {
  locationId: string
  vendorUserId: string
  payment: StatementRow
  onClose: () => void
}

/** Takes a whole payment back, with every ticket it covered. Mount it only while open. */
function VoidVendorPaymentDialog({ locationId, vendorUserId, payment, onClose }: VoidVendorPaymentDialogProps) {
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const refresh = useRefreshVendorPayments()
  const error = reason.trim().length < 3 ? 'Enter a reason' : null
  const count = payment.tickets.length

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (error || saving) return
    setSaving(true)
    try {
      await voidVendorPaymentAPI(locationId, vendorUserId, payment.id, reason.trim())
      notifySuccess('Payment voided')
      refresh()
      onClose()
    } catch (err) {
      refresh()
      notifyError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Could not void the payment',
      )
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Void this payment?</DialogTitle>
          <DialogDescription>
            {rupees(payment.paid)} goes back into petty cash and is owed again for{' '}
            {count === 1 ? `ticket ${payment.tickets[0]!.ticketNumber}` : `all ${count} tickets it covered`}.
            {count > 1 && ' To take back the payment of one ticket only, void it on that ticket.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div>
            <Label htmlFor="void-vendor-reason" className="mb-1 block text-xs font-semibold text-gray-700">
              Reason
            </Label>
            <Textarea
              id="void-vendor-reason"
              rows={2}
              maxLength={450}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={submitted && !!error}
            />
            {submitted && error && <p className="mt-1 text-xs text-red-600">{error}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <SaveButton type="submit" saving={saving}>
              Void payment
            </SaveButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
