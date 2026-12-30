import { DatePicker } from '@/components/ui/date-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { TicketSettlementDetails } from '@/lib/types/serviceBilling'
import { rupees, type usePaymentDetails } from '../chargeForm'

export const Field = ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) => (
  <div>
    <Label htmlFor={id} className="mb-1 block text-xs font-semibold text-gray-700">
      {label}
    </Label>
    {children}
  </div>
)

/** What is owed and where the money can be sent. */
export function PayeeSummary({
  label,
  amount,
  vendor,
}: {
  label: string
  amount: number
  vendor: TicketSettlementDetails['vendor']
}) {
  const bank = [vendor.bankAccountName, vendor.bankAccountNumber, vendor.bankIfsc].filter(Boolean).join(', ')
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg bg-gray-50 px-3 py-2 text-sm">
      <dt className="text-gray-600">{label}</dt>
      <dd className="text-right font-semibold tabular-nums text-gray-900">{rupees(amount)}</dd>
      {vendor.upiId && (
        <>
          <dt className="text-gray-600">UPI ID</dt>
          <dd className="break-all text-right text-gray-900">{vendor.upiId}</dd>
        </>
      )}
      {bank && (
        <>
          <dt className="text-gray-600">Bank account</dt>
          <dd className="break-words text-right text-gray-900">{bank}</dd>
        </>
      )}
    </dl>
  )
}

interface PaymentFieldsProps {
  payment: ReturnType<typeof usePaymentDetails>
  categories: TicketSettlementDetails['categories']
  /** The amount field, when it can be changed. */
  amountField?: React.ReactNode
  error?: string | null
}

export function PaymentFields({ payment: { details, set }, categories, amountField, error }: PaymentFieldsProps) {
  return (
    <>
      <Field id="pay-vendor-category" label="From petty cash">
        <NativeSelect
          id="pay-vendor-category"
          value={details.categoryId}
          onChange={(e) => set({ categoryId: e.target.value })}
          className="w-full"
        >
          {categories.map((c) => (
            <NativeSelectOption key={c.id} value={c.id}>
              {c.departmentName}: {c.name} ({rupees(c.balance)})
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        {amountField}
        <Field id="pay-vendor-mode" label="Paid by">
          <NativeSelect
            id="pay-vendor-mode"
            value={details.paymentMode}
            onChange={(e) => set({ paymentMode: e.target.value as 'CASH' | 'UPI' })}
            className="w-full"
          >
            <NativeSelectOption value="CASH">Cash</NativeSelectOption>
            <NativeSelectOption value="UPI">UPI</NativeSelectOption>
          </NativeSelect>
        </Field>
        {!amountField && <PaymentDate details={details} set={set} />}
      </div>
      {error && (
        <p id="pay-vendor-error" role="alert" className="-mt-2 text-xs text-red-600">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {amountField && <PaymentDate details={details} set={set} />}
        <Field id="pay-vendor-reference" label="Reference (optional)">
          <Input
            id="pay-vendor-reference"
            maxLength={100}
            value={details.referenceNumber}
            onChange={(e) => set({ referenceNumber: e.target.value })}
          />
        </Field>
        <Field id="pay-vendor-bill" label="Their bill number (optional)">
          <Input
            id="pay-vendor-bill"
            maxLength={120}
            value={details.vendorBillNumber}
            onChange={(e) => set({ vendorBillNumber: e.target.value })}
          />
        </Field>
        <Field id="pay-vendor-file" label="Bill photo or PDF (optional)">
          <Input
            id="pay-vendor-file"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => set({ bill: e.target.files?.[0] ?? null })}
          />
        </Field>
        {!amountField && <PaymentNotes details={details} set={set} />}
      </div>
      {amountField && <PaymentNotes details={details} set={set} />}
    </>
  )
}

type Part = Pick<ReturnType<typeof usePaymentDetails>, 'details' | 'set'>

const PaymentDate = ({ details, set }: Part) => (
  <Field id="pay-vendor-date" label="Payment date">
    <DatePicker
      id="pay-vendor-date"
      value={details.paymentDate}
      onChange={(paymentDate) => set({ paymentDate })}
      maxDate={new Date()}
      className="w-full"
    />
  </Field>
)

const PaymentNotes = ({ details, set }: Part) => (
  <Field id="pay-vendor-notes" label="Notes (optional)">
    <Input
      id="pay-vendor-notes"
      maxLength={1000}
      value={details.notes}
      onChange={(e) => set({ notes: e.target.value })}
    />
  </Field>
)
