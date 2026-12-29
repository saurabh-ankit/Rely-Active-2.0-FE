import { useState } from 'react'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { isApprovalRequired, toastApprovalRequested } from '@/hooks/react-query/expenseApproval'
import { useVendorDues } from '@/hooks/react-query/serviceBilling'
import { useRefreshVendorPayments } from '@/hooks/react-query/vendorPayment'
import { settleVendorAPI } from '@/lib/services/serviceBillingService'
import type { DueGroup } from '@/lib/types/serviceBilling'
import { Field, PayeeSummary, PaymentFields } from '@/pages/Tickets/components/PaymentFields'
import { rupees, usePaymentDetails } from '@/pages/Tickets/chargeForm'
import { notifyError, notifySuccess } from '@/utils/toast'
import { formatDateDisplay } from '../../constants'
import BudgetHint from '../approvals/BudgetHint'
import { closedUpTo, settleError, totalOwed } from './payables'

interface PersonProps {
  locationId: string
  person: { vendorUserId: string; name: string }
  onClose: () => void
}

const LoadError = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <div className="space-y-3 text-sm">
    <p className="text-red-600">{message}</p>
    <Button type="button" variant="outline" size="sm" onClick={onRetry}>
      Try again
    </Button>
  </div>
)

function SettleForm({ locationId, person, onClose, group }: PersonProps & { group: DueGroup }) {
  const refresh = useRefreshVendorPayments()
  const [upTo, setUpTo] = useState('')
  // Tickets with a payment waiting for approval start left out.
  const [left, setLeft] = useState<ReadonlySet<string>>(
    () => new Set(group.tickets.filter((t) => t.awaitingApproval).map((t) => t.settlementId)),
  )
  const payment = usePaymentDetails({ categoryId: group.defaultCategoryId ?? group.categories[0]?.id ?? '' })
  const [saving, setSaving] = useState(false)

  const listed = closedUpTo(group.tickets, upTo)
  const selected = listed.filter((t) => !left.has(t.settlementId))
  const total = totalOwed(selected)
  const category = group.categories.find((c) => c.id === payment.details.categoryId)
  const error = settleError(selected, category?.balance)

  const toggle = (id: string, checked: boolean) =>
    setLeft((current) => {
      const next = new Set(current)
      if (checked) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = (checked: boolean) => setLeft(new Set(checked ? [] : group.tickets.map((t) => t.settlementId)))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (error || saving) return
    setSaving(true)
    try {
      const paid = await settleVendorAPI(locationId, person.vendorUserId, {
        ...payment.cleaned(),
        settlementIds: selected.map((t) => t.settlementId),
        total,
      })
      if (isApprovalRequired(paid)) toastApprovalRequested(paid.message)
      else notifySuccess(`${rupees(total)} paid to ${person.name}`)
      refresh()
      onClose()
    } catch (err) {
      // What is owed or the balance may have changed since the dialog opened.
      refresh()
      notifyError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Could not record the payment',
      )
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field id="settle-up-to" label="Tickets closed up to">
        <DatePicker
          id="settle-up-to"
          value={upTo}
          onChange={setUpTo}
          maxDate={new Date()}
          placeholder="Today"
          className="w-full sm:w-56"
        />
      </Field>
      {listed.length === 0 ? (
        <p className="text-sm text-gray-600">No unpaid tickets were closed by then.</p>
      ) : (
        <div className="rounded-lg border border-gray-200">
          <label className="flex items-center gap-3 border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700">
            <Checkbox
              checked={selected.length === listed.length}
              onCheckedChange={(checked) => toggleAll(checked === true)}
            />
            {selected.length} of {listed.length} tickets chosen
          </label>
          <ul className="max-h-56 divide-y divide-gray-100 overflow-y-auto">
            {listed.map((t) => (
              <li key={t.settlementId}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-gray-50">
                  <Checkbox
                    checked={!left.has(t.settlementId)}
                    onCheckedChange={(checked) => toggle(t.settlementId, checked === true)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-gray-900">{t.title}</span>
                    <span className="block text-xs text-gray-500">
                      {t.ticketNumber} · closed {formatDateDisplay(t.closedOn)}
                      {t.paidAmount > 0 && ` · ${rupees(t.paidAmount)} already paid`}
                    </span>
                    {t.awaitingApproval && (
                      <span className="block text-xs font-medium text-amber-800">Payment waiting for approval</span>
                    )}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums text-gray-900">{rupees(t.owed)}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      <PayeeSummary label="Total to pay" amount={total} vendor={group.vendor} />
      <PaymentFields payment={payment} categories={group.categories} error={error} />
      {!error && category && (
        <BudgetHint departmentId={category.departmentId} departmentName={category.departmentName} amount={total} />
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
          Cancel
        </Button>
        <SaveButton type="submit" saving={saving} disabled={!!error || saving}>
          Pay {rupees(total)}
        </SaveButton>
      </div>
    </form>
  )
}

/** Pays an outsourced person for many tickets of one department with one payment, from its petty cash. */
function PayStaff(props: PersonProps) {
  const { data, isError, refetch } = useVendorDues(props.person.vendorUserId)
  const [groupKey, setGroupKey] = useState<string | null>(null)
  const group = data?.groups.find((g) => g.key === groupKey) ?? data?.groups[0]

  if (isError) return <LoadError message="Could not load the tickets." onRetry={() => void refetch()} />
  if (!data) return <p className="py-6 text-sm text-gray-500">Loading…</p>
  return (
    <div className="space-y-4">
      {data.reopened > 0 && (
        <p className="text-xs text-amber-800">
          {data.reopened === 1 ? '1 unpaid ticket was' : `${data.reopened} unpaid tickets were`} reopened and can be
          paid once closed again.
        </p>
      )}
      {data.groups.length > 1 && (
        <Field id="settle-department" label="Department">
          <NativeSelect
            id="settle-department"
            value={group?.key}
            onChange={(e) => setGroupKey(e.target.value)}
            className="w-full"
          >
            {data.groups.map((g) => (
              <NativeSelectOption key={g.key} value={g.key}>
                {g.departmentName} ({rupees(totalOwed(g.tickets))})
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {group ? (
        <SettleForm key={group.key} {...props} group={group} />
      ) : (
        <p className="py-4 text-sm text-gray-700">There is nothing to pay right now.</p>
      )}
    </div>
  )
}

export default PayStaff
