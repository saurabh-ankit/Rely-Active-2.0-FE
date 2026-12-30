import { Fragment, useState } from 'react'
import { TableRowsSkeleton } from '@/components/ui/skeleton'
import { CountUp } from '@/components/common/CountUp'
import {
  ArrowRightLeft,
  CalendarDays,
  CreditCard,
  Download,
  FileText,
  Loader2,
  Pencil,
  ReceiptIndianRupee,
} from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { toast } from 'sonner'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { apiErrorMessage, useUnitInvoices } from '@/hooks/react-query/billing'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { useLocationContext } from '@/hooks/useLocation'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import { getBillingDocumentAPI } from '@/lib/services/billingService'
import type { Invoice } from '@/lib/types/billing'
import { cn } from '@/lib/utils'
import { RecordPaymentModal } from './RecordPaymentModal'
import { ConsumerTag, OldFlatTag, PaidBar, StatusPill, TablePager } from './billingUi'
import {
  formatDmy,
  formatInr,
  formatPeriod,
  isPayable,
  monthLabel,
  openPdf,
  PAYMENT_METHOD_LABEL,
} from './billingFormat'
import { Expand, ExpandChevron } from '@/components/common/Expand'

/** Unpaid invoices that nothing was carried out of can still be edited; a ticket's is changed on the ticket. */
const isEditable = (inv: Invoice) =>
  inv.billingMode !== 'IMMEDIATE' &&
  Number(inv.paidAmount) === 0 &&
  inv.receipts.length === 0 &&
  ['DRAFT', 'PENDING', 'OVERDUE'].includes(inv.status)

const COLUMNS = ['', 'Invoice', 'Billing Period', 'Status', 'Invoice Amount', 'Paid', 'Balance', 'Actions']

interface InvoicesListProps {
  unitId: string
  onEditInvoice: (invoice: Invoice) => void
}

/** All invoices of a flat; a row opens to its charges, totals and payments. */
export function InvoicesList({ unitId, onEditInvoice }: InvoicesListProps) {
  const { selectedLocationId } = useLocationContext()
  const invoicesAccess = useResourceAccess(RESOURCE.BILLING_INVOICES)
  const receiptsAccess = useResourceAccess(RESOURCE.BILLING_RECEIPTS)
  const [page, setPage] = useState(1)
  const { data, isLoading } = useUnitInvoices(unitId, page)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [paying, setPaying] = useState<Invoice | null>(null)
  const [opening, setOpening] = useState<string | null>(null)

  /** Opens a PDF in a new tab (the tab is opened on the click, so pop-up blockers allow it). */
  const showPdf = (key: string, getUrl: () => Promise<string>) => {
    setOpening(key)
    openPdf(getUrl)
      .catch((e) => toast.error(apiErrorMessage(e, 'Could not open the PDF')))
      .finally(() => setOpening(null))
  }

  const invoices = data?.invoices ?? []
  // Unpaid invoices of a flat the residents moved here from: owed (and payable) here.
  const oldFlatInvoices = data?.fromPreviousFlats ?? []
  const total = data?.pagination.total ?? 0

  const renderRow = (inv: Invoice, fromOldFlat: boolean) => {
    const isOpen = expanded === inv.id
    const payable = isPayable(inv.status)
    const balance = payable ? inv.remainingBalance : 0
    const toggle = () => setExpanded(isOpen ? null : inv.id)
    return (
      <Fragment key={inv.id}>
        <TableRow
          onClick={toggle}
          className={cn(
            'cursor-pointer border-b border-gray-100 transition-colors hover:bg-gray-50/70',
            isOpen && 'bg-[#2b4f7e]/[0.03] hover:bg-[#2b4f7e]/[0.03]',
          )}
        >
          <TableCell className="px-3 py-3.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={isOpen ? 'Collapse' : 'Expand'}
              aria-expanded={isOpen}
              onClick={(e) => {
                e.stopPropagation()
                toggle()
              }}
              className="h-7 w-7 rounded-md p-1 text-gray-500 hover:bg-gray-200/70"
            >
              <ExpandChevron open={isOpen} from="right" className="h-4 w-4" />
            </Button>
          </TableCell>
          <TableCell className="px-3 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2b4f7e]/10 text-[#2b4f7e]">
                <FileText className="h-4 w-4" />
              </span>
              <div>
                <p className="font-semibold whitespace-nowrap text-gray-900">{inv.invoiceNumber}</p>
                <p className="text-xs text-gray-500">Created {formatDmy(inv.createdAt)}</p>
                {fromOldFlat && (
                  <div className="mt-1">
                    <OldFlatTag unitNumber={inv.unitNumber} />
                  </div>
                )}
              </div>
            </div>
          </TableCell>
          <TableCell className="px-3 py-3.5">
            <p className="font-medium whitespace-nowrap text-gray-800">
              {inv.billingMode === 'IMMEDIATE' ? 'Ticket invoice' : monthLabel(String(inv.startDate).slice(0, 7))}
            </p>
            <p className="flex items-center gap-1 text-xs whitespace-nowrap text-gray-500">
              <CalendarDays className="h-3 w-3" />
              {formatPeriod(inv.startDate, inv.endDate)}
            </p>
          </TableCell>
          <TableCell className="px-3 py-3.5">
            <StatusPill status={inv.status} />
            {inv.dueDate && payable && <p className="mt-1 text-[11px] text-gray-500">Due {formatDmy(inv.dueDate)}</p>}
          </TableCell>
          <TableCell className="px-3 py-3.5 text-right">
            <p className="font-bold text-gray-900 tabular-nums">{formatInr(inv.discountedAmount)}</p>
            <p className="text-[11px] whitespace-nowrap text-gray-500">
              {formatInr(inv.subtotal)}
              {inv.discount ? ` − ${formatInr(inv.discount)}` : ''}
              {inv.tax ? ` + GST ${formatInr(inv.tax)}` : ''}
            </p>
          </TableCell>
          <TableCell className="px-3 py-3.5 text-right">
            {inv.carriedForwardTo ? (
              <>
                <p className="font-semibold text-emerald-600 tabular-nums">
                  {formatInr(inv.carriedForwardTo.paidAmount)}
                </p>
                <p className="text-[11px] whitespace-nowrap text-gray-500">via {inv.carriedForwardTo.invoiceNumber}</p>
                <PaidBar
                  paid={inv.carriedForwardTo.paidAmount}
                  total={inv.carriedForwardTo.amount}
                  className="mt-1 ml-auto w-24"
                />
              </>
            ) : (
              <>
                <p className="font-semibold text-emerald-600 tabular-nums">{formatInr(inv.paidAmount)}</p>
                <PaidBar paid={inv.paidAmount} total={inv.discountedAmount} className="mt-1.5 ml-auto w-24" />
              </>
            )}
          </TableCell>
          <TableCell className="px-3 py-3.5 text-right">
            {inv.carriedForwardTo ? (
              inv.status === 'PAID' ? (
                <span className="text-xs font-semibold whitespace-nowrap text-emerald-600">
                  Paid via {inv.carriedForwardTo.invoiceNumber}
                </span>
              ) : (
                <span className="inline-flex flex-col items-end text-xs font-medium whitespace-nowrap text-purple-700">
                  <span className="inline-flex items-center gap-1">
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    Moved to {inv.carriedForwardTo.invoiceNumber}
                  </span>
                  <span className="text-[11px] font-normal text-gray-500">
                    {formatInr(inv.carriedForwardTo.amount - inv.carriedForwardTo.paidAmount)} due there
                  </span>
                </span>
              )
            ) : balance > 0 ? (
              <p className="font-bold text-rose-600 tabular-nums">{formatInr(balance)}</p>
            ) : (
              <span className="text-xs font-semibold text-emerald-600">Settled</span>
            )}
          </TableCell>
          <TableCell className="px-3 py-3.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-end gap-1">
              {balance > 0 && receiptsAccess.canCreate && (
                <Button
                  size="sm"
                  className="h-8 bg-emerald-600 text-white hover:bg-emerald-700"
                  onClick={() => setPaying(inv)}
                >
                  <CreditCard className="mr-1 h-3.5 w-3.5" />
                  Pay
                </Button>
              )}
              {!fromOldFlat && isEditable(inv) && invoicesAccess.canUpdate && (
                <Button
                  variant="ghost"
                  size="icon"
                  title="Edit invoice"
                  aria-label="Edit invoice"
                  className="h-8 w-8 text-[#2b6cb0]"
                  onClick={() => onEditInvoice(inv)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                title="Invoice PDF"
                aria-label="Invoice PDF"
                className="h-8 w-8"
                disabled={opening === inv.id}
                onClick={() =>
                  showPdf(inv.id, async () => inv.pdfUrl || getBillingDocumentAPI(selectedLocationId, inv.id))
                }
              >
                {opening === inv.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              </Button>
            </div>
          </TableCell>
        </TableRow>

        {isOpen && (
          <TableRow className="border-b border-gray-200 bg-[#2b4f7e]/[0.03]">
            <TableCell colSpan={COLUMNS.length} className="px-5 pt-1 pb-5">
              <Expand open appear>
                <InvoiceDetail
                  invoice={inv}
                  opening={opening}
                  onReceiptPdf={(receiptId) =>
                    showPdf(receiptId, async () => getBillingDocumentAPI(selectedLocationId, inv.id, receiptId))
                  }
                />
              </Expand>
            </TableCell>
          </TableRow>
        )}
      </Fragment>
    )
  }

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-xl font-bold text-gray-900">All Invoices</h3>
        <p className="text-sm text-gray-500">
          {total} invoice{total === 1 ? '' : 's'} · click a row to see its charges and payments
        </p>
      </div>

      <Card className="gap-0 overflow-hidden rounded-xl border-gray-200 bg-white shadow-2xs">
        <Table className="w-full min-w-[960px] text-sm">
          <TableHeader>
            <TableRow className="border-b border-gray-200 bg-gray-50/80">
              {COLUMNS.map((c, i) => (
                <TableHead
                  key={c || 'expand'}
                  className={cn(
                    'px-3 py-3 text-left text-[11px] font-semibold tracking-wide whitespace-nowrap text-gray-600 uppercase',
                    !c && 'w-10',
                    i >= 4 && i <= 6 && 'text-right',
                    c === 'Actions' && 'text-right',
                  )}
                >
                  {c}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRowsSkeleton columns={COLUMNS.length} />
            ) : invoices.length === 0 && oldFlatInvoices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={COLUMNS.length} className="p-0">
                  <EmptyState
                    icon={FileText}
                    title="No invoices yet for this flat"
                    description="Invoices appear here once they're generated for this flat."
                  />
                </TableCell>
              </TableRow>
            ) : (
              <>
                {oldFlatInvoices.length > 0 && (
                  <>
                    <TableRow className="border-b border-amber-100 bg-amber-50/70">
                      <TableCell
                        colSpan={COLUMNS.length}
                        className="px-4 py-2 text-xs font-bold tracking-wide text-amber-800 uppercase"
                      >
                        From old flat · bills from before the residents moved here (unpaid ones are carried into this
                        flat’s next invoice)
                      </TableCell>
                    </TableRow>
                    {oldFlatInvoices.map((inv) => renderRow(inv, true))}
                    {invoices.length > 0 && (
                      <TableRow className="border-b border-gray-100 bg-gray-50/70">
                        <TableCell
                          colSpan={COLUMNS.length}
                          className="px-4 py-2 text-xs font-bold tracking-wide text-gray-600 uppercase"
                        >
                          This flat’s invoices
                        </TableCell>
                      </TableRow>
                    )}
                  </>
                )}
                {invoices.map((inv) => renderRow(inv, false))}
              </>
            )}
          </TableBody>
        </Table>
      </Card>

      <TablePager page={page} totalPages={data?.pagination.totalPages ?? 1} onPage={setPage} />

      {paying && <RecordPaymentModal key={paying.id} invoice={paying} onOpenChange={(o) => !o && setPaying(null)} />}
    </div>
  )
}

/** Expanded row: the invoice's charges, its totals and the payments made on it. */
function InvoiceDetail({
  invoice: inv,
  opening,
  onReceiptPdf,
}: {
  invoice: Invoice
  opening: string | null
  onReceiptPdf: (receiptId: string) => void
}) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        {/* Charges */}
        <Card className="gap-0 overflow-hidden rounded-lg border-gray-200 bg-white">
          <p className="border-b border-gray-100 px-4 py-2.5 text-xs font-semibold tracking-wide text-gray-600 uppercase">
            Charges ({inv.services.length})
          </p>
          <Table className="w-full text-sm">
            <TableHeader>
              <TableRow className="bg-gray-50/70 text-xs text-gray-500">
                <TableHead className="px-4 py-2 text-left font-medium">Service</TableHead>
                <TableHead className="px-4 py-2 text-left font-medium">Description</TableHead>
                <TableHead className="px-4 py-2 text-center font-medium">Qty</TableHead>
                <TableHead className="px-4 py-2 text-right font-medium">Price</TableHead>
                <TableHead className="px-4 py-2 text-right font-medium">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {inv.services.map((s) => (
                <TableRow key={s.id} className="border-t border-gray-100 align-top">
                  <TableCell className="px-4 py-2.5">
                    <p className="font-medium text-gray-900">{s.name}</p>
                    {(s.consumerName || s.fromUnitNumber) && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        <ConsumerTag type={s.consumerType} name={s.consumerName} />
                        <OldFlatTag unitNumber={s.fromUnitNumber} />
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-gray-500">{s.description}</TableCell>
                  <TableCell className="px-4 py-2.5 text-center tabular-nums">
                    {Number(s.quantity) === 0 ? 'N/A' : Number(s.quantity)}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-right tabular-nums">{formatInr(s.price)}</TableCell>
                  <TableCell
                    className={cn(
                      'px-4 py-2.5 text-right font-medium tabular-nums',
                      s.total < 0 ? 'text-emerald-700' : 'text-gray-900',
                    )}
                  >
                    {formatInr(s.total)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        {/* Payments */}
        <Card className="gap-0 overflow-hidden rounded-lg border-gray-200 bg-white">
          <p className="border-b border-gray-100 px-4 py-2.5 text-xs font-semibold tracking-wide text-gray-600 uppercase">
            Payments ({inv.receipts.length})
          </p>
          {inv.receipts.length === 0 ? (
            <p className="px-4 py-5 text-center text-sm text-gray-500">
              {inv.carriedForwardTo
                ? `Paid through ${inv.carriedForwardTo.invoiceNumber}: ${formatInr(inv.carriedForwardTo.paidAmount)} of ${formatInr(inv.carriedForwardTo.amount)}`
                : 'No payments recorded yet'}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {inv.receipts.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <ReceiptIndianRupee className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900">{r.receiptNumber}</p>
                    <p className="text-xs text-gray-500">
                      {formatDmy(r.createdAt)} · {PAYMENT_METHOD_LABEL[r.paymentMethod]}
                      {r.paymentReference ? ` · Ref ${r.paymentReference}` : ''}
                    </p>
                    {r.appliedTo.some((a) => a.carried) && (
                      <p className="mt-0.5 text-[11px] text-purple-700">
                        {r.appliedTo
                          .map((a) => `${formatInr(a.amount)} to ${a.carried ? a.invoiceNumber : 'this invoice'}`)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-emerald-600 tabular-nums">{formatInr(r.paidAmount)}</p>
                    {r.invoiceRemainingBalance !== null && (
                      <p className="text-[11px] text-gray-500">
                        Balance after{' '}
                        <span className={r.invoiceRemainingBalance > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                          {formatInr(r.invoiceRemainingBalance)}
                        </span>
                      </p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Receipt PDF"
                    aria-label="Receipt PDF"
                    className="h-8 w-8"
                    disabled={opening === r.id}
                    onClick={() => onReceiptPdf(r.id)}
                  >
                    {opening === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {inv.notes && <p className="text-xs text-gray-500">Notes: {inv.notes}</p>}
      </div>

      {/* Totals */}
      <Card className="gap-0 h-fit space-y-1.5 rounded-lg border-gray-200 bg-white p-4 text-sm">
        <p className="mb-2 text-xs font-semibold tracking-wide text-gray-600 uppercase">Summary</p>
        <Row label="Subtotal" value={formatInr(inv.subtotal)} />
        {inv.discount !== 0 && (
          <Row
            label={`Discount${inv.discountReason ? ` (${inv.discountReason})` : ''}`}
            value={`− ${formatInr(inv.discount)}`}
            className="text-emerald-700"
          />
        )}
        {inv.gst && (
          <>
            <Row label={`CGST @ ${inv.gst.cgstRate}%`} value={formatInr(inv.gst.cgst)} className="text-gray-600" />
            <Row label={`SGST @ ${inv.gst.sgstRate}%`} value={formatInr(inv.gst.sgst)} className="text-gray-600" />
          </>
        )}
        {inv.creditAmount > 0 && (
          <Row label="Credit carried to next bill" value={formatInr(inv.creditAmount)} className="text-emerald-700" />
        )}
        {inv.carriedForwardAmount !== 0 && (
          <Row
            label="Previous balance carried forward"
            value={formatInr(inv.carriedForwardAmount)}
            className="text-purple-700"
          />
        )}
        <Row
          countUp
          label="Total"
          value={formatInr(inv.discountedAmount)}
          className="border-t border-gray-100 pt-2 text-base font-bold text-gray-900"
        />
        {inv.carriedForwardTo ? (
          <>
            <Row
              label={`Paid via ${inv.carriedForwardTo.invoiceNumber}`}
              value={formatInr(inv.carriedForwardTo.paidAmount)}
              className="font-semibold text-emerald-600"
            />
            <PaidBar paid={inv.carriedForwardTo.paidAmount} total={inv.carriedForwardTo.amount} className="my-1" />
          </>
        ) : (
          <>
            <Row countUp label="Paid" value={formatInr(inv.paidAmount)} className="font-semibold text-emerald-600" />
            <PaidBar paid={inv.paidAmount} total={inv.discountedAmount} className="my-1" />
          </>
        )}
        {inv.carriedForwardTo ? (
          <p
            className={cn(
              'rounded-md px-2.5 py-2 text-xs',
              inv.status === 'PAID' ? 'bg-emerald-50 text-emerald-800' : 'bg-purple-50 text-purple-800',
            )}
          >
            {formatInr(inv.carriedForwardTo.amount)} was moved to {inv.carriedForwardTo.invoiceNumber}.{' '}
            {inv.status === 'PAID'
              ? 'It has been paid in full there.'
              : `${formatInr(inv.carriedForwardTo.paidAmount)} paid there so far.`}
          </p>
        ) : (
          <Row
            countUp
            label="Balance"
            value={inv.remainingBalance > 0 ? formatInr(inv.remainingBalance) : 'Settled'}
            className={cn('font-bold', inv.remainingBalance > 0 ? 'text-rose-600' : 'text-emerald-600')}
          />
        )}
      </Card>
    </div>
  )
}

const Row = ({
  label,
  value,
  className,
  countUp = false,
}: {
  label: string
  value: string
  className?: string
  /** Roll the figure up when the summary opens, and from old to new after a payment. */
  countUp?: boolean
}) => (
  <div className={cn('flex justify-between gap-3', className)}>
    <span>{label}</span>
    <span className="tabular-nums">{countUp ? <CountUp text={value} duration={0.7} /> : value}</span>
  </div>
)
