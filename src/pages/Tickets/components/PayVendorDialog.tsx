import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Wallet } from 'lucide-react'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { isApprovalRequired, toastApprovalRequested } from '@/hooks/react-query/expenseApproval'
import { useRefreshVendorPayments } from '@/hooks/react-query/vendorPayment'
import { getTicketSettlementAPI, payTicketVendorAPI } from '@/lib/services/serviceBillingService'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import AddMoneyModal from '@/pages/Expenses/PettyCash/components/AddMoneyModal'
import BudgetHint from '@/pages/Expenses/PettyCash/components/approvals/BudgetHint'
import type { TicketCharging, TicketSettlementDetails } from '@/lib/types/serviceBilling'
import { notifyError, notifySuccess } from '@/utils/toast'
import { rupees, amountError, departmentCash, leftToPay, usePaymentDetails } from '../chargeForm'
import { Field, PayeeSummary, PaymentFields } from './PaymentFields'

interface Props {
  ticketId: string
  locationId: string | null
  onClose: () => void
  onPaid?: (charging: TicketCharging) => void
}

type TopUp = { categoryId: string; amount: number; description: string }

function PayForm({
  details,
  onAddMoney,
  ...props
}: Props & { details: TicketSettlementDetails; onAddMoney: ((topUp: TopUp) => void) | undefined }) {
  const { ticketId, locationId, onClose, onPaid } = props
  const { settlement, vendor, categories, defaultCategoryId } = details
  const left = leftToPay(settlement)
  const refresh = useRefreshVendorPayments()
  const [amount, setAmount] = useState(String(left))
  const payment = usePaymentDetails({
    categoryId: defaultCategoryId ?? categories[0]?.id ?? '',
    vendorBillNumber: settlement.vendorBillNumber,
  })
  const [saving, setSaving] = useState(false)

  const category = categories.find((c) => c.id === payment.details.categoryId)
  const error = category ? amountError(amount, left, category.balance) : 'Choose a petty cash category'
  const isShort = !!category && Number(amount) > category.balance && Number(amount) <= left
  const held = category ? departmentCash(categories, category.departmentId) : 0

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (error || saving) return
    setSaving(true)
    try {
      const paid = await payTicketVendorAPI(locationId, ticketId, { ...payment.cleaned(), amount: Number(amount) })
      refresh()
      if (isApprovalRequired(paid)) {
        toastApprovalRequested(paid.message)
      } else {
        onPaid?.(paid.data as TicketCharging)
        notifySuccess(`${rupees(Number(amount))} paid to ${vendor.name}`)
      }
      onClose()
    } catch (err) {
      // The balance or what is owed may have changed since the dialog opened.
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
      {details.pendingAmount !== null && (
        <p className="text-xs text-amber-800">
          A payment of {rupees(details.pendingAmount)} for this ticket is waiting for approval.
        </p>
      )}
      <PayeeSummary label="Left to pay" amount={left} vendor={vendor} />
      {category && (
        <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2 text-sm">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
            <dt className="font-medium text-gray-700">{category.departmentName} petty cash</dt>
            <dd className={`text-right font-semibold tabular-nums ${held > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {rupees(held)}
            </dd>
            {!error && (
              <>
                <dt className="text-gray-600">After this payment</dt>
                <dd className="text-right tabular-nums text-gray-900">{rupees(held - Number(amount))}</dd>
              </>
            )}
          </dl>
          {isShort && onAddMoney && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2 bg-white"
              onClick={() =>
                onAddMoney({
                  categoryId: category.id,
                  amount: Math.round((Number(amount) - category.balance) * 100) / 100,
                  description: `To pay ${vendor.name} for ticket ${details.ticket.ticketNumber}`,
                })
              }
            >
              <Wallet className="size-4" /> Add money to {category.name}
            </Button>
          )}
        </div>
      )}
      <PaymentFields
        payment={payment}
        categories={categories}
        error={
          error && `${error}${isShort ? '. Add money to it, pay part of the amount, or choose another category.' : ''}`
        }
        amountField={
          <Field id="pay-vendor-amount" label="Amount (₹)">
            <Input
              id="pay-vendor-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? 'pay-vendor-error' : undefined}
            />
          </Field>
        }
      />
      {!error && category && (
        <BudgetHint
          departmentId={category.departmentId}
          departmentName={category.departmentName}
          amount={Number(amount)}
        />
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
          Cancel
        </Button>
        <SaveButton type="submit" saving={saving} disabled={!!error || saving}>
          Record payment
        </SaveButton>
      </div>
    </form>
  )
}

/** Pays a ticket's outsourced person out of the department's petty cash. Mount it only while open. */
export function PayVendorDialog(props: Props) {
  const { ticketId, locationId, onClose } = props
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ['ticket-settlement', locationId, ticketId, 'pay'],
    queryFn: () => getTicketSettlementAPI(locationId, ticketId),
    // Balances move with every payment: never start from an old one.
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const vendor = data?.vendor
  const pettyCash = useResourceAccess(RESOURCE.EXPENSES_PETTY_CASH)
  const [topUp, setTopUp] = useState<TopUp | null>(null)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{vendor ? `Pay ${vendor.name}` : 'Pay outsourced person'}</DialogTitle>
          <DialogDescription>
            {data
              ? `Ticket ${data.ticket.ticketNumber}${vendor?.agencyName ? `, ${vendor.agencyName}` : ''}. The money is taken out of the department's petty cash.`
              : "The money is taken out of the department's petty cash."}
          </DialogDescription>
        </DialogHeader>
        {isError ? (
          <div className="space-y-3 text-sm">
            <p className="text-red-600">Could not load the payment details.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : !data ? (
          <p className="py-6 text-sm text-gray-500">{isFetching ? 'Loading…' : ''}</p>
        ) : leftToPay(data.settlement) <= 0 ? (
          <p className="py-4 text-sm text-gray-700">There is nothing left to pay for this ticket.</p>
        ) : (
          <PayForm {...props} details={data} onAddMoney={pettyCash.canCreate ? setTopUp : undefined} />
        )}
        {/* Outside the payment form, so saving the top-up does not submit the payment too. */}
        {topUp && <AddMoneyModal prefill={topUp} onClose={() => setTopUp(null)} />}
      </DialogContent>
    </Dialog>
  )
}
