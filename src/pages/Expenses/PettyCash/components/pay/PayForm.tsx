import { useRef, useState } from 'react'
import { format } from 'date-fns'
import { FileText, Paperclip, X, PackagePlus } from 'lucide-react'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { usePettyCashCategories } from '@/hooks/react-query/pettyCash'
import {
  useAssetServicePayments,
  usePayVendor,
  usePurchaseOrderPayments,
  useRefreshPayablePurchaseOrders,
} from '@/hooks/react-query/vendorPayment'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import type { PayableKind, VendorFundingSource, VendorPayInput } from '@/lib/types/vendorPayment'
import { formatCurrencyINR, formatDateDisplay } from '../../constants'
import {
  ACCEPTED_DOCUMENT_TYPES,
  MAX_DOCUMENT_BYTES,
  VENDOR_FORM_PAYMENT_MODES,
  VENDOR_PAYMENT_MODE_LABELS,
  isBalanceMode,
  cashOf,
} from '../../vendorConstants'
import BudgetHint from '../approvals/BudgetHint'
import CategorySplitPicker from '../CategorySplitPicker'
import { validateCategorySplit, type CategorySplitValue } from '../categorySplit'
import { ChoiceButtons, FormSection } from '../expense/ExpenseFields'
import { LIMITS } from '../vendor/inputFilters'
import { money, type PayItem, type Payee } from './payables'
import { useCenterData } from '@/hooks/react-query/centerInventory'
import { useLocationStore } from '@/lib/stores/locationStore'
import type { PurchaseOrder } from '@/lib/types/centerInventory'
import { PurchaseOrderForm } from '@/pages/Inventory/PurchaseOrderForm'

type PayStatus = VendorPayInput['paymentStatus']
const STATUS_LABELS: Record<PayStatus, string> = {
  PAID: 'In full',
  PARTIALLY_PAID: 'In part',
  UNDER_VERIFICATION: 'Under verification',
}

const PAID_FROM: Array<{ value: VendorFundingSource; label: string }> = [
  { value: 'BANK_EXTERNAL', label: 'Bank' },
  { value: 'PETTY_CASH', label: 'Petty cash' },
]

const NO_CATEGORY: CategorySplitValue = {
  categoryId: '',
  splitEnabled: false,
  splitCategoryIds: [],
  customPercentages: false,
  percentages: {},
}

const NOUNS: Record<PayableKind, string> = { BILL: 'bill', PO: 'purchase order', SERVICE: 'asset service' }

/** The payment before this one, so that nothing is paid twice by mistake. */
const LastPayment = ({ kind, id }: { kind: PayableKind; id: string }) => {
  const { data: orderPayments } = usePurchaseOrderPayments(kind === 'PO' ? id : null)
  const { data: servicePayments } = useAssetServicePayments(kind === 'SERVICE' ? id : null)
  const last = (orderPayments ?? servicePayments)?.data?.payments?.at(-1)
  if (!last) return null
  return (
    <p className="rounded-md bg-sky-50 px-3 py-1.5 text-xs text-sky-800">
      Last payment: <span className="font-semibold">{formatCurrencyINR(last.amountPaid)}</span> on{' '}
      {formatDateDisplay(last.paymentDate ?? last.createdAt)} (
      {VENDOR_PAYMENT_MODE_LABELS[last.paymentMethod] ?? last.paymentMethod})
    </p>
  )
}

interface PurchaseOrderItemsProps {
  poId: string
  /** The order's total changed. */
  onChanged: () => void
}

/** What a purchase order is for, to check before paying it; more can be added until stock comes in. */
const PurchaseOrderItems = ({ poId, onChanged }: PurchaseOrderItemsProps) => {
  const locationId = useLocationStore((s) => s.selectedLocationId) ?? ''
  const refreshPayable = useRefreshPayablePurchaseOrders()
  const [adding, setAdding] = useState(false)
  const { data: order, isLoading } = useCenterData<PurchaseOrder>(locationId, `purchase-orders/${poId}`, {})
  const canAdd = !!order && order.status === 'approved' && (order.receipts?.length ?? 0) === 0

  if (isLoading) return <p className="text-xs text-gray-500">Loading items...</p>
  if (!order) return null
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-700">Items in {order.poNumber}</span>
        {canAdd && (
          <Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}>
            <PackagePlus className="mr-1.5 h-4 w-4" />
            Add items
          </Button>
        )}
      </div>
      <ul className="divide-y rounded-md border text-xs">
        {order.items.map((line) => (
          <li key={line.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
            <span className="min-w-0 truncate font-medium">{line.itemName}</span>
            <span className="shrink-0 text-gray-600">
              {line.orderedDisplay} × {formatCurrencyINR(line.agreedPrice)}
            </span>
          </li>
        ))}
      </ul>
      {adding && (
        <PurchaseOrderForm
          locationId={locationId}
          record={order}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false)
            onChanged()
            refreshPayable()
          }}
        />
      )}
    </div>
  )
}

interface PayFormProps {
  payee: Payee & { kind: PayableKind }
  /** What to start with ticked. */
  itemId?: string | undefined
  /** The payment went through; the form closes itself a moment later. */
  onPaid: () => void
  onClose: () => void
}

/** Pays a vendor for one or several bills, purchase orders or asset services with one payment. */
const PayForm = ({ payee, itemId, onPaid, onClose }: PayFormProps) => {
  const { kind, dues: items } = payee
  const noun = NOUNS[kind]
  const { data: categoriesData } = usePettyCashCategories()
  const categories = (categoriesData?.data?.categories ?? []).filter((c) => c.isActive)
  const mutation = usePayVendor()
  const { saved, flashSaved } = useSavedFlash()

  const [ticked, setTicked] = useState<string[]>(() => (itemId ? [itemId] : items.length === 1 ? [items[0]!.id] : []))
  const [status, setStatus] = useState<PayStatus>('PAID')
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [funding, setFunding] = useState<VendorFundingSource>('BANK_EXTERNAL')
  const [mode, setMode] = useState('NET_BANKING')
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [pickedCategory, setPickedCategory] = useState<CategorySplitValue | null>(null)
  const [reference, setReference] = useState('')
  const [bankName, setBankName] = useState('')
  const [notes, setNotes] = useState('')
  const [invoice, setInvoice] = useState<File | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement | null>(null)

  const chosen = items.filter((i) => ticked.includes(i.id))
  const inFull = status === 'PAID'
  // Part of a balance is typed on purpose; under verification starts at what is owed.
  const amountText = (item: PayItem) =>
    inFull
      ? String(item.outstanding)
      : (amounts[item.id] ?? (status === 'PARTIALLY_PAID' ? '' : String(item.outstanding)))
  const amountOf = (item: PayItem) => Number(amountText(item)) || 0
  const total = money(chosen.reduce((sum, i) => sum + amountOf(i), 0))

  // A bill that was already booked to a category is paid from that one unless another is picked.
  const booked = chosen.map((i) => i.categoryId).find((id) => id && categories.some((c) => c.id === id))
  const category = pickedCategory ?? { ...NO_CATEGORY, categoryId: booked ?? '' }
  const payCategory = category.splitEnabled ? undefined : categories.find((c) => c.id === category.categoryId)

  const fromPettyCash = funding === 'PETTY_CASH'
  const chooseFunding = (value: VendorFundingSource) => {
    setFunding(value)
    if (value === funding) return
    setMode(value === 'PETTY_CASH' ? 'CASH' : 'NET_BANKING')
  }

  const pickInvoice = (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = ''
    if (!file) return
    if (!ACCEPTED_DOCUMENT_TYPES.includes(file.type)) {
      return setError('The bill must be a PDF, image, Word or Excel file')
    }
    if (file.size > MAX_DOCUMENT_BYTES) return setError('The bill must be 20 MB or smaller')
    setError(null)
    setInvoice(file)
  }

  const problem = (): string | null => {
    if (chosen.length === 0) return `Choose at least one ${noun}`
    for (const item of chosen) {
      const amount = amountOf(item)
      if (!(amount > 0)) return `Enter how much to pay on ${item.label}`
      if (amount > item.outstanding + 0.001) {
        return `${item.label}: only ${formatCurrencyINR(item.outstanding)} is owed`
      }
    }
    return validateCategorySplit(category, true) ?? null
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const message = problem()
    setError(message)
    if (message) return
    const input: VendorPayInput = {
      allocations: chosen.map((i) => ({ id: i.id, amount: amountOf(i) })),
      paymentStatus: status,
      paymentMode: mode,
      fundingSource: funding,
      paymentDate: date,
      ...(reference.trim() && { paymentReference: reference.trim() }),
      ...(!fromPettyCash && bankName.trim() && { bankName: bankName.trim() }),
      ...(notes.trim() && { notes: notes.trim() }),
      ...(category.splitEnabled
        ? {
            categoryIds: category.splitCategoryIds,
            ...(category.customPercentages && {
              categoryDistributions: category.splitCategoryIds.map((categoryId) => ({
                categoryId,
                percentage: Number(category.percentages[categoryId]),
              })),
            }),
          }
        : { categoryId: category.categoryId }),
      invoice,
    }
    mutation.mutate(
      { kind, input },
      {
        onSuccess: () => {
          onPaid()
          flashSaved(onClose)
        },
      },
    )
  }

  const toggle = (id: string, on: boolean) => {
    setTicked((ids) => (on ? [...ids, id] : ids.filter((v) => v !== id)))
    setError(null)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">What for?</legend>
        <div className="divide-y rounded-lg border">
          {items.length > 1 && (
            <label
              htmlFor="pay-all"
              className="flex cursor-pointer items-center gap-2 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700"
            >
              <Checkbox
                id="pay-all"
                checked={chosen.length === items.length}
                indeterminate={chosen.length > 0 && chosen.length < items.length}
                onCheckedChange={(on) => setTicked(on === true ? items.map((i) => i.id) : [])}
              />
              Select all
            </label>
          )}
          {items.map((item) => {
            const on = ticked.includes(item.id)
            const left = money(item.outstanding - amountOf(item))
            return (
              <div key={item.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                <label
                  htmlFor={`pay-pick-${item.id}`}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm"
                >
                  <Checkbox
                    id={`pay-pick-${item.id}`}
                    checked={on}
                    onCheckedChange={(v) => toggle(item.id, v === true)}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-gray-900">{item.label}</span>
                    <span className="block text-xs text-gray-500">
                      {item.detail}
                      {item.paid > 0 && ` · ${formatCurrencyINR(item.paid)} of ${formatCurrencyINR(item.total)} paid`}
                    </span>
                  </span>
                </label>
                {on && !inFull ? (
                  <div className="flex flex-col items-end gap-1">
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      aria-label={`Amount to pay on ${item.label}`}
                      aria-invalid={left < 0}
                      className="h-8 w-32"
                      value={amountText(item)}
                      onChange={(e) => setAmounts((a) => ({ ...a, [item.id]: e.target.value }))}
                    />
                    <span className={`text-xs ${left < 0 ? 'text-red-600' : 'text-gray-500'}`}>
                      {left < 0
                        ? `Only ${formatCurrencyINR(item.outstanding)} is owed`
                        : `${formatCurrencyINR(left)} still owed after this`}
                    </span>
                  </div>
                ) : (
                  <span className="shrink-0 text-sm font-medium tabular-nums text-gray-900">
                    {formatCurrencyINR(item.outstanding)}
                  </span>
                )}
              </div>
            )
          })}
        </div>
        {chosen.length === 1 && kind !== 'BILL' && <LastPayment key={chosen[0]!.id} kind={kind} id={chosen[0]!.id} />}
        {chosen.length === 1 && kind === 'PO' && (
          <PurchaseOrderItems key={chosen[0]!.id} poId={chosen[0]!.id} onChanged={() => setAmounts({})} />
        )}
      </fieldset>

      <div className="space-y-2">
        <Label>Pay from</Label>
        <ChoiceButtons options={PAID_FROM} value={funding} onChange={chooseFunding} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="pay-status">Pay</Label>
          <Select
            value={status}
            onValueChange={(v) => {
              if (!v) return
              setStatus(v)
              setAmounts({})
              setError(null)
            }}
          >
            <SelectTrigger id="pay-status" className="w-full">
              <SelectValue>{STATUS_LABELS[status]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(STATUS_LABELS) as PayStatus[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="pay-mode">Payment mode</Label>
          <Select value={mode} onValueChange={(v) => v && setMode(v)}>
            <SelectTrigger id="pay-mode" className="w-full">
              <SelectValue>{VENDOR_PAYMENT_MODE_LABELS[mode]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {/* Petty cash leaves the box as cash or UPI only. */}
              {VENDOR_FORM_PAYMENT_MODES.filter((m) => !fromPettyCash || isBalanceMode(m)).map((m) => (
                <SelectItem key={m} value={m}>
                  {VENDOR_PAYMENT_MODE_LABELS[m]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="pay-date">Payment date</Label>
          <DatePicker
            id="pay-date"
            value={date}
            onChange={setDate}
            maxDate={new Date()}
            clearable={false}
            className="w-full"
          />
        </div>
      </div>

      <div className="space-y-2">
        <CategorySplitPicker
          idPrefix="pay"
          categories={categories}
          value={category}
          onChange={(next) => {
            setPickedCategory(next)
            setError(null)
          }}
          amount={total}
          required
        />
        {payCategory && total > 0 && (
          <BudgetHint
            departmentId={payCategory.departmentId}
            departmentName={payCategory.department?.name}
            amount={total}
            cash={fromPettyCash ? cashOf(payCategory) : null}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
          <Paperclip className="mr-1.5 h-4 w-4" />
          {invoice ? 'Replace bill' : 'Attach their bill'}
        </Button>
        {invoice && (
          <span className="flex items-center gap-1 text-xs text-gray-700">
            <FileText className="h-4 w-4" />
            <span className="max-w-48 truncate">{invoice.name}</span>
            <button type="button" aria-label="Remove bill" onClick={() => setInvoice(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        )}
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPTED_DOCUMENT_TYPES.join(',')}
          className="hidden"
          onChange={(e) => pickInvoice(e.target.files?.[0])}
        />
      </div>

      <FormSection
        title="More details"
        hint={fromPettyCash ? 'Reference, notes' : 'Reference, bank, notes'}
        open={moreOpen}
        onToggle={() => setMoreOpen((o) => !o)}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="pay-reference">Reference / transaction no.</Label>
            <Input
              id="pay-reference"
              maxLength={LIMITS.reference}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
          {!fromPettyCash && (
            <div className="space-y-2">
              <Label htmlFor="pay-bank">Bank</Label>
              <Input
                id="pay-bank"
                maxLength={LIMITS.bank}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
              />
            </div>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="pay-notes">Notes</Label>
          <Textarea
            id="pay-notes"
            rows={2}
            maxLength={LIMITS.paymentNote}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </FormSection>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <SaveButton
          type="submit"
          saving={mutation.isPending}
          saved={saved}
          className="gap-2 bg-[#2a517c] text-white hover:bg-[#476587]"
        >
          {mutation.isPending ? 'Saving...' : `Pay${total > 0 ? ` ${formatCurrencyINR(total)}` : ''}`}
        </SaveButton>
      </div>
    </form>
  )
}

export default PayForm
