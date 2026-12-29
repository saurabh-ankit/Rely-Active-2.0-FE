import { useMemo, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useApproveExpense, useExpenseApproval, useRejectExpense } from '@/hooks/react-query/expenseApproval'
import { usePettyCashCategories } from '@/hooks/react-query/pettyCash'
import { formatCurrencyINR, formatDateDisplay, PAYMENT_MODE_LABELS } from '../../constants'
import { reasonText, SOURCE_LABEL, STATUS_LABEL, STATUS_STYLE } from './approvalLabels'
import type { ExpenseApprovalRequest } from '@/lib/types/expenseApproval'

interface ApprovalDetailDialogProps {
  requestId: string
  onClose: () => void
}

type Field = { label: string; value: string }

const text = (value: unknown): string => (value == null || value === '' ? '' : String(value))
const titleCase = (value: unknown): string =>
  text(value)
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase())
const money = (value: unknown): string => (Number(value) > 0 ? formatCurrencyINR(Number(value)) : '')
const date = (value: unknown): string => (text(value) ? formatDateDisplay(text(value)) : '')
const mode = (value: unknown): string =>
  PAYMENT_MODE_LABELS[value as keyof typeof PAYMENT_MODE_LABELS] ?? titleCase(value)

/** The expense as it was entered, in the order a person fills the form. Empty fields are left out. */
function expenseFields(
  request: ExpenseApprovalRequest,
  categoryName: (id: unknown) => string,
): { fields: Field[]; files: Array<{ label: string; url: string }> } {
  const payload = (request.payload ?? {}) as {
    input?: Record<string, unknown>
    receiptUrl?: string | null
    docs?: Array<{ fileUrl?: string; documentName?: string; fileName?: string }>
    vendorName?: string
    tickets?: Array<{ ticketNumber: string }>
    billUrl?: string | null
    invoiceUrl?: string | null
    /** Set when a bill already entered is being paid, rather than a new expense added. */
    kind?: string
  }
  const input = payload.input ?? {}
  const categories = [input.categoryId, ...((input.categoryIds as unknown[]) ?? [])].filter(Boolean)
  const category = [...new Set(categories)].map(categoryName).join(', ')

  const paysWhatIsOwed =
    request.sourceType === 'PO_PAYMENT' ||
    request.sourceType === 'SERVICE_PAYMENT' ||
    (request.sourceType === 'VENDOR_PAYMENT' && payload.kind === 'BILL_PAYMENT')
  const raw: Array<[string, string]> = paysWhatIsOwed
    ? [
        ['Payment date', date(input.paymentDate)],
        ['Category', category || text(input.categoryName)],
        ['Payment status', titleCase(input.paymentStatus)],
        ['Payment mode', mode(input.paymentMode)],
        ['Paid from', titleCase(input.fundingSource)],
        ['Bank', text(input.bankName)],
        ['Reference', text(input.paymentReference)],
        ['Notes', text(input.notes)],
      ]
    : request.sourceType === 'VENDOR_PAYMENT'
      ? [
          ['Expense date', date(input.expenseDate)],
          ['Particulars', text(input.particulars)],
          ['Vendor', text(input.vendorName)],
          ['Category', category || text(input.categoryName)],
          ['Bill number', text(input.billNumber)],
          ['Payable', money(input.payableAmount)],
          ['Paid', money(input.paidAmount)],
          ['Payment status', titleCase(input.paymentStatus)],
          ['Payment mode', mode(input.paymentMode)],
          ['Paid from', titleCase(input.fundingSource)],
          ['Reference', text(input.referenceNumber)],
          ['Remarks', text(input.remarks)],
        ]
      : request.sourceType === 'TICKET_PAYMENT'
        ? [
            ['Paid to', text(payload.vendorName)],
            ['Payment date', date(input.paymentDate)],
            ['Tickets', (payload.tickets ?? []).map((t) => t.ticketNumber).join(', ')],
            ['From petty cash', category],
            ['Payment mode', mode(input.paymentMode)],
            ['Reference', text(input.referenceNumber)],
            ['Their bill number', text(input.vendorBillNumber)],
            ['Notes', text(input.notes)],
          ]
        : [
            ['Date', date(input.date)],
            ['Description', text(input.description)],
            ['Category', category || text(input.category)],
            ['Payment mode', mode(input.paymentMode)],
            ['Reference', text(input.referenceNumber)],
            ['Vendor', text(input.otherThanPOVendor)],
          ]

  const files = [
    ...(payload.invoiceUrl ? [{ label: 'Their bill', url: payload.invoiceUrl }] : []),
    ...(payload.billUrl ? [{ label: 'Their bill', url: payload.billUrl }] : []),
    ...(payload.receiptUrl ? [{ label: 'Receipt', url: payload.receiptUrl }] : []),
    ...(payload.docs ?? [])
      .filter((d) => d.fileUrl)
      .map((d) => ({ label: d.documentName || d.fileName || 'Document', url: d.fileUrl as string })),
  ]
  return { fields: raw.filter(([, value]) => value).map(([label, value]) => ({ label, value })), files }
}

/**
 * One expense request: the expense as it was entered, why it was held, and (for the person it was sent
 * to) Approve or Reject. A rejection needs a note, which the requester is shown.
 */
const ApprovalDetailDialog = ({ requestId, onClose }: ApprovalDetailDialogProps) => {
  const { data: request, isLoading, isError } = useExpenseApproval(requestId)
  const { data: categoriesData } = usePettyCashCategories()
  const approve = useApproveExpense()
  const reject = useRejectExpense()
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const busy = approve.isPending || reject.isPending

  const categoryNames = useMemo(
    () => new Map((categoriesData?.data?.categories ?? []).map((c) => [c.id, c.name])),
    [categoriesData],
  )
  const details = useMemo(
    () => (request ? expenseFields(request, (id) => categoryNames.get(String(id)) ?? '') : { fields: [], files: [] }),
    [request, categoryNames],
  )

  const trimmedNote = note.trim()

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {request ? `${formatCurrencyINR(request.amount)} · ${request.department.name}` : 'Expense request'}
          </DialogTitle>
          <DialogDescription>
            {request
              ? `${SOURCE_LABEL[request.sourceType]} requested by ${request.requester.name ?? 'someone'} on ${formatDateDisplay(request.createdAt)}`
              : isError
                ? 'This request could not be opened.'
                : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {isLoading && <p className="text-sm text-slate-500">Loading…</p>}

        {request && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[request.status]}`}>
                {STATUS_LABEL[request.status]}
              </span>
              <span className="text-xs text-slate-500">Sent to {request.approver?.name ?? 'the property admins'}</span>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Why it needs approval</p>
              <ul className="mt-1 list-disc pl-4 text-sm text-amber-900">
                {request.reasons.map((reason) => (
                  <li key={reason}>{reasonText(reason, request)}</li>
                ))}
              </ul>
              <p className="mt-1 text-[11px] text-amber-800">
                When it was raised: {formatCurrencyINR(request.availableSnapshot)} available
                {request.limitSnapshot == null ? '' : `, ${formatCurrencyINR(request.limitSnapshot)} limit per expense`}
                .
              </p>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Expense</dt>
                <dd className="text-sm font-semibold text-slate-900">{request.summary}</dd>
              </div>
              {details.fields.map((field) => (
                <div key={field.label}>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{field.label}</dt>
                  <dd className="text-sm text-slate-800 break-words">{field.value}</dd>
                </div>
              ))}
            </dl>

            {details.files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {details.files.map((file) => (
                  <a
                    key={file.url}
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#005390] hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> {file.label}
                  </a>
                ))}
              </div>
            )}

            {request.status !== 'PENDING' && (
              <div
                className={`rounded-xl border px-4 py-3 text-sm ${
                  request.status === 'APPROVED'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                <p className="font-semibold">
                  {STATUS_LABEL[request.status]} by {request.decidedBy?.name ?? 'an approver'}
                  {request.decidedAt ? ` on ${formatDateDisplay(request.decidedAt)}` : ''}
                </p>
                {request.decisionNote && <p className="mt-1 whitespace-pre-wrap">Note: {request.decisionNote}</p>}
                {request.status === 'APPROVED' && <p className="mt-1 text-xs">Recorded when it was approved.</p>}
              </div>
            )}

            {request.canDecide && rejecting && (
              <div className="space-y-2">
                <Label htmlFor="expense-reject-note">
                  Why is it rejected? <span className="text-red-500">*</span>
                </Label>
                <Textarea
                  id="expense-reject-note"
                  rows={3}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="The requester is shown this note."
                />
              </div>
            )}

            {request.canDecide && (
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                {rejecting ? (
                  <>
                    <Button type="button" variant="outline" onClick={() => setRejecting(false)} disabled={busy}>
                      Back
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      disabled={!trimmedNote || busy}
                      isLoading={reject.isPending}
                      onClick={() => reject.mutate({ id: request.id, note: trimmedNote }, { onSuccess: onClose })}
                    >
                      Reject expense
                    </Button>
                  </>
                ) : (
                  <>
                    <Button type="button" variant="outline" onClick={() => setRejecting(true)} disabled={busy}>
                      Reject
                    </Button>
                    <Button
                      type="button"
                      variant="success"
                      disabled={busy}
                      isLoading={approve.isPending}
                      onClick={() => approve.mutate(request.id, { onSuccess: onClose })}
                    >
                      Approve &amp; record
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default ApprovalDetailDialog
