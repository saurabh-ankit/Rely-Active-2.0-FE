import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAssetServicePayments, usePurchaseOrderPayments } from '@/hooks/react-query/vendorPayment'
import type { AssetServicePayment, PoPayment, VendorPayment } from '@/lib/types/vendorPayment'
import { formatCurrencyINR, formatDateDisplay, userDisplayName } from '../../constants'
import {
  ACKNOWLEDGEMENT_LABELS,
  DOCUMENT_TYPE_LABELS,
  FUNDING_SOURCE_LABELS,
  VENDOR_PAYMENT_MODE_LABELS,
  VENDOR_PAID_LABELS,
  VENDOR_STATUS_STYLES,
  isNoVendorName,
  residentName,
} from '../../vendorConstants'
import { ResidentDueBadge } from '../ResidentDue'
import VoidPoPaymentDialog from './VoidPoPaymentDialog'

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-xs text-gray-500">{label}</dt>
    <dd className="mt-0.5 break-words text-sm text-gray-900">{children || '—'}</dd>
  </div>
)

interface VendorPaymentDetailsDialogProps {
  record: VendorPayment
  onClose: () => void
  /** Whether the user may void payments made against the purchase order. */
  canVoid?: boolean
}

const VendorPaymentDetailsDialog = ({ record, onClose, canVoid = false }: VendorPaymentDetailsDialogProps) => {
  const [voiding, setVoiding] = useState<{ kind: 'PO' | 'ASSET'; payment: PoPayment | AssetServicePayment } | null>(
    null,
  )
  const { data: poData } = usePurchaseOrderPayments(record.sourceType === 'PO' ? record.poId : null)
  const poPayments = poData?.data?.payments ?? []
  const { data: serviceData } = useAssetServicePayments(record.sourceType === 'ASSET' ? record.serviceLogId : null)
  const servicePayments = serviceData?.data?.payments ?? []
  const due = record.residentDue
  const payable = Number(record.payableAmount)
  const paid = Number(record.paidAmount)
  const history = [...(record.paymentHistory ?? [])].reverse()

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {record.paymentNumber}
            <Badge className={VENDOR_STATUS_STYLES[record.paymentStatus]}>
              {VENDOR_PAID_LABELS[record.paymentStatus]}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {isNoVendorName(record.vendorName)
              ? 'No vendor entered'
              : `${record.vendorName} · ${record.vendorType === 'REGISTERED' ? 'Registered vendor' : 'Direct vendor'}`}
          </DialogDescription>
        </DialogHeader>

        <dl className="grid gap-4 sm:grid-cols-3">
          <Field label="Date of expense">{formatDateDisplay(record.expenseDate)}</Field>
          <Field label="Payment date">{formatDateDisplay(record.paymentDate)}</Field>
          <Field label="Category">{record.categoryName}</Field>
          <Field label="Bill number">{record.billNumber}</Field>
          <Field label="Vendor phone">{record.vendorPhone}</Field>
          <Field label="Vendor email">{record.vendorEmail}</Field>
          <div className="sm:col-span-3">
            <Field label="Vendor address">{record.vendorAddress}</Field>
          </div>
          <Field label="Resident">{record.resident ? residentName(record.resident) : due?.residents.join(', ')}</Field>
          {due && <Field label="Flat">{due.flats.join(', ')}</Field>}
          <Field label="Charged to resident">
            {due
              ? `${formatCurrencyINR(due.amount)} (without GST)`
              : record.residentCharge != null && formatCurrencyINR(record.residentCharge)}
          </Field>
          {due && (
            <>
              <Field label="Resident payment">
                <ResidentDueBadge due={due} />
              </Field>
              <Field label="Resident's invoice">
                {due.invoices.length > 0 &&
                  due.invoices.map((invoice) => (
                    <Link
                      key={invoice.id}
                      to={`/admin/billing-management/invoice/${invoice.unitId}?tab=invoices`}
                      className="block text-[#005390] hover:underline"
                    >
                      {invoice.invoiceNumber}
                    </Link>
                  ))}
              </Field>
              <Field label="Received from resident (without GST)">{formatCurrencyINR(due.received)}</Field>
            </>
          )}
          {record.recovery && (
            <Field label="Back in petty cash">
              {record.recovery.putBack !== 0
                ? [formatCurrencyINR(record.recovery.putBack), record.recovery.categories.join(', ')]
                    .filter(Boolean)
                    .join(' · ')
                : 'Nothing: petty cash has not paid for this'}
            </Field>
          )}
          <Field label="Added by">{userDisplayName(record.createdByUser)}</Field>
          <Field label="Payable to vendor">{formatCurrencyINR(payable)}</Field>
          <Field label="Paid to vendor">{formatCurrencyINR(paid)}</Field>
          <Field label="Still to pay vendor">{formatCurrencyINR(Math.max(0, payable - paid))}</Field>
          <Field label="Payment mode">
            {record.paymentMode ? (VENDOR_PAYMENT_MODE_LABELS[record.paymentMode] ?? record.paymentMode) : null}
          </Field>
          <Field label="Paid from">{FUNDING_SOURCE_LABELS[record.fundingSource]}</Field>
          <Field label="Bank">{record.bankName}</Field>
          <Field label="Reference">{record.referenceNumber}</Field>
          <Field label="Acknowledgement">{ACKNOWLEDGEMENT_LABELS[record.acknowledgementChannel]}</Field>
          <Field label="Source">
            {record.sourceType === 'PETTY_CASH'
              ? 'Petty cash entry'
              : record.sourceType === 'PO'
                ? 'Purchase order'
                : record.sourceType === 'ASSET'
                  ? 'Asset service'
                  : record.sourceType !== 'TICKET'
                    ? 'Entered here'
                    : record.ticket && (
                        <Link
                          to={`/admin/tickets?ticketId=${record.ticket.id}`}
                          className="text-[#005390] hover:underline"
                        >
                          Outsourced ticket {record.ticket.ticketNumber}
                        </Link>
                      )}
          </Field>
        </dl>

        <div className="space-y-1">
          <p className="text-xs text-gray-500">Particulars</p>
          <p className="whitespace-pre-wrap text-sm text-gray-900">{record.particulars}</p>
          {record.remarks && (
            <>
              <p className="pt-2 text-xs text-gray-500">Remarks</p>
              <p className="whitespace-pre-wrap text-sm text-gray-900">{record.remarks}</p>
            </>
          )}
        </div>

        <section className="space-y-2">
          <h4 className="text-sm font-semibold text-gray-900">Items</h4>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Item</th>
                  <th className="px-3 py-2 text-right font-medium">Qty</th>
                  <th className="px-3 py-2 text-right font-medium">Unit price</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(record.lineItems ?? []).map((line) => (
                  <tr key={line.id} className="border-t">
                    <td className="px-3 py-2">{line.itemName}</td>
                    <td className="px-3 py-2 text-right">{Number(line.quantity)}</td>
                    <td className="px-3 py-2 text-right">{formatCurrencyINR(line.unitPrice)}</td>
                    <td className="px-3 py-2 text-right font-medium">{formatCurrencyINR(line.payableAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-2">
          <h4 className="text-sm font-semibold text-gray-900">Payment history</h4>
          {history.length === 0 ? (
            <p className="text-sm text-gray-500">No payments recorded yet.</p>
          ) : (
            <ol className="space-y-2">
              {history.map((entry) => (
                <li key={entry.id} className="rounded-md border px-3 py-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-gray-900">
                      {entry.amountPaid != null ? formatCurrencyINR(entry.amountPaid) : '—'}
                      {entry.mode && (
                        <span className="ml-2 font-normal text-gray-500">
                          {VENDOR_PAYMENT_MODE_LABELS[entry.mode] ?? entry.mode}
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-gray-500">{entry.at}</span>
                  </div>
                  <p className="mt-0.5 text-gray-700">{entry.note}</p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {[entry.updatedByName, entry.bankName, entry.referenceNumber && `Ref ${entry.referenceNumber}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        {record.sourceType === 'PO' && (
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-gray-900">Purchase order payments</h4>
            {poPayments.length === 0 ? (
              <p className="text-sm text-gray-500">No payments recorded against this purchase order.</p>
            ) : (
              <ul className="space-y-1.5">
                {poPayments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                  >
                    <span>
                      <span className="font-medium">{payment.paymentNumber}</span>
                      <span className="ml-2 text-gray-600">{formatCurrencyINR(payment.amountPaid)}</span>
                      <span className="ml-2 text-xs text-gray-500">
                        {[
                          VENDOR_PAYMENT_MODE_LABELS[payment.paymentMethod] ?? payment.paymentMethod,
                          payment.paymentDate && formatDateDisplay(payment.paymentDate),
                          payment.pettyCashId || payment.allocationGroupId ? 'Petty cash' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    {canVoid && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:text-red-700"
                        onClick={() => setVoiding({ kind: 'PO', payment })}
                      >
                        Void
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {record.sourceType === 'ASSET' && (
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-gray-900">Service payments</h4>
            {servicePayments.length === 0 ? (
              <p className="text-sm text-gray-500">No payments recorded against this asset service.</p>
            ) : (
              <ul className="space-y-1.5">
                {servicePayments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                  >
                    <span>
                      <span className="font-medium">{payment.paymentNumber}</span>
                      <span className="ml-2 text-gray-600">{formatCurrencyINR(payment.amountPaid)}</span>
                      <span className="ml-2 text-xs text-gray-500">
                        {[
                          VENDOR_PAYMENT_MODE_LABELS[payment.paymentMethod] ?? payment.paymentMethod,
                          payment.paymentDate && formatDateDisplay(payment.paymentDate),
                          payment.pettyCashId || payment.allocationGroupId ? 'Petty cash' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    {canVoid && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:text-red-700"
                        onClick={() => setVoiding({ kind: 'ASSET', payment })}
                      >
                        Void
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="space-y-2">
          <h4 className="text-sm font-semibold text-gray-900">Documents</h4>
          {(record.documents ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">No documents attached.</p>
          ) : (
            <ul className="space-y-1.5">
              {(record.documents ?? []).map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-sm"
                >
                  <a
                    href={doc.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-w-0 items-center gap-1 truncate text-[#005390] hover:underline"
                  >
                    <span className="truncate">{doc.documentName}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                  <span className="text-xs text-gray-500">{DOCUMENT_TYPE_LABELS[doc.documentType]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </DialogContent>
      {voiding && (
        <VoidPoPaymentDialog kind={voiding.kind} payment={voiding.payment} onClose={() => setVoiding(null)} />
      )}
    </Dialog>
  )
}

export default VendorPaymentDetailsDialog
