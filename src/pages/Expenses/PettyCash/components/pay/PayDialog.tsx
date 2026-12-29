import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { useVendorAccounts } from '@/hooks/react-query/serviceBilling'
import { usePayableAssetServices, usePayableBills, usePayablePurchaseOrders } from '@/hooks/react-query/vendorPayment'
import { useUserStore } from '@/lib/stores/userStore'
import type { PayableKind } from '@/lib/types/vendorPayment'
import { cn } from '@/lib/utils'
import { presetRange } from '@/pages/Reports/dateRange'
import { formatCurrencyINR } from '../../constants'
import PayForm from './PayForm'
import PayStaff from './PayStaff'
import { PAYEE_KIND_LABELS, buildPayees, payeeOf, type PayTarget, type Payee, type PayeeKind } from './payables'

const KIND_STYLES: Record<PayeeKind, string> = {
  BILL: 'bg-slate-50 text-slate-700 ring-slate-200',
  PO: 'bg-sky-50 text-sky-700 ring-sky-200',
  SERVICE: 'bg-violet-50 text-violet-700 ring-violet-200',
  STAFF: 'bg-amber-50 text-amber-800 ring-amber-200',
}

const KindTag = ({ kind }: { kind: PayeeKind }) => (
  <span
    className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset', KIND_STYLES[kind])}
  >
    {PAYEE_KIND_LABELS[kind]}
  </span>
)

interface PayDialogProps {
  locationId: string
  /** What to open with, from its row; without one, the dialog asks who to pay. Mount fresh for each open. */
  target?: PayTarget | null
  onClose: () => void
}

/** The one place to pay what is owed: a vendor's bill, purchase order or asset service, or outsourced staff. */
const PayDialog = ({ locationId, target = null, onClose }: PayDialogProps) => {
  const bills = usePayableBills()
  const orders = usePayablePurchaseOrders()
  const services = usePayableAssetServices()
  const [range] = useState(() => {
    const [from, to] = presetRange('thisMonth')
    return { from, to }
  })
  const accounts = useVendorAccounts(range, null)
  const queries = [bills, orders, services, accounts]
  const isLoading = queries.some((q) => q.isLoading)
  const failed = queries.filter((q) => q.isError)

  const myId = useUserStore((s) => s.user?.id)
  const payees = useMemo(
    () =>
      buildPayees({
        bills: bills.data?.data ?? [],
        orders: orders.data?.data ?? [],
        services: services.data?.data ?? [],
        people: accounts.data?.people ?? [],
        myId,
      }),
    [bills.data, orders.data, services.data, accounts.data, myId],
  )
  // undefined = not touched yet: what the dialog was opened with.
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  // Paid in full, they drop off the list before the dialog closes: keep showing who was paid until then.
  const [paid, setPaid] = useState<Payee | null>(null)
  const payee = paid ?? (picked === undefined ? payeeOf(payees, target) : payees.find((p) => p.key === picked))

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Pay</DialogTitle>
          <DialogDescription>
            Vendor bills, purchase orders, asset services and outsourced staff the property still owes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="pay-who">Who do you want to pay?</Label>
          <Combobox
            items={payees}
            value={payee ?? null}
            onValueChange={(value: Payee | null) => setPicked(value?.key ?? null)}
            itemToStringLabel={(p: Payee) => p.name}
            isItemEqualToValue={(a: Payee, b: Payee) => a.key === b.key}
          >
            <ComboboxInput
              id="pay-who"
              className="h-9 w-full rounded-xl"
              placeholder={isLoading ? 'Loading...' : 'Search a vendor or person...'}
              showClear
            />
            <ComboboxContent>
              <ComboboxEmpty>Nobody by that name is owed anything.</ComboboxEmpty>
              <ComboboxList>
                {(p: Payee) => (
                  <ComboboxItem key={p.key} value={p}>
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="truncate">{p.name}</span>
                      <KindTag kind={p.kind} />
                      <span className="ml-auto shrink-0 tabular-nums text-gray-600">{formatCurrencyINR(p.owed)}</span>
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          {payee && (
            <p className="flex items-center gap-2 text-xs text-gray-600">
              <KindTag kind={payee.kind} /> {formatCurrencyINR(payee.owed)} owed
            </p>
          )}
          {!isLoading && failed.length === 0 && payees.length === 0 && (
            <p className="text-sm text-gray-600">Nothing is waiting to be paid.</p>
          )}
          {failed.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <p className="text-red-600">Some of what is owed could not be loaded.</p>
              <Button type="button" size="sm" variant="outline" onClick={() => failed.forEach((q) => void q.refetch())}>
                Try again
              </Button>
            </div>
          )}
        </div>

        {payee &&
          (payee.kind === 'STAFF' ? (
            <PayStaff
              key={payee.key}
              locationId={locationId}
              person={{ vendorUserId: payee.id, name: payee.name }}
              onClose={onClose}
            />
          ) : (
            <PayForm
              key={payee.key}
              payee={payee as Payee & { kind: PayableKind }}
              itemId={
                target && target.kind !== 'STAFF' && payee.dues.some((i) => i.id === target.itemId)
                  ? target.itemId
                  : undefined
              }
              onPaid={() => setPaid(payee)}
              onClose={onClose}
            />
          ))}
      </DialogContent>
    </Dialog>
  )
}

export default PayDialog
