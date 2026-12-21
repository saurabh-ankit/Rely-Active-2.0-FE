import { useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { FileText, PackagePlus, Paperclip, X } from 'lucide-react'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { usePettyCashCategories } from '@/hooks/react-query/pettyCash'
import { useCenterData } from '@/hooks/react-query/centerInventory'
import {
  useAssetServicePayments,
  usePayableAssetServices,
  usePayablePurchaseOrders,
  useRecordAssetServicePayment,
  useRecordPoPayment,
  usePurchaseOrderPayments,
  useRefreshPayablePurchaseOrders,
} from '@/hooks/react-query/vendorPayment'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import { useLocationStore } from '@/lib/stores/locationStore'
import type { PurchaseOrder } from '@/lib/types/centerInventory'
import type { PoPaymentInput, VendorFundingSource } from '@/lib/types/vendorPayment'
import { cn } from '@/lib/utils'
import { PurchaseOrderForm } from '@/pages/Inventory/PurchaseOrderForm'
import { formatCurrencyINR } from '../../constants'
import {
  ACCEPTED_DOCUMENT_TYPES,
  FUNDING_SOURCE_LABELS,
  MAX_DOCUMENT_BYTES,
  VENDOR_FORM_PAYMENT_MODES,
  VENDOR_PAYMENT_MODE_LABELS,
  VENDOR_STATUS_LABELS,
  isBalanceMode,
} from '../../vendorConstants'
import CategorySplitPicker from '../CategorySplitPicker'
import { validateCategorySplit, type CategorySplitValue } from '../categorySplit'

const money = (value: number) => Math.round(value * 100) / 100
const todayYmd = () => format(new Date(), 'yyyy-MM-dd')

/** One figure of a purchase order's balance, tinted by what it means. */
const BalanceStat = ({ label, value, tone }: { label: string; value: number; tone: 'neutral' | 'paid' | 'due' }) => {
  const styles = {
    neutral: 'border-gray-200 bg-gray-50 text-gray-900',
    paid: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    due: 'border-amber-200 bg-amber-50 text-amber-700',
  }[tone]
  return (
    <div className={`rounded-md border px-3 py-2 ${styles}`}>
      <p className="text-[11px] font-medium uppercase tracking-wide opacity-80">{label}</p>
      <p className="text-sm font-semibold">{formatCurrencyINR(value)}</p>
    </div>
  )
}

/** Total, paid so far and outstanding of an order, with how far it is paid. */
const PoBalanceSummary = ({ total, paid, outstanding }: { total: number; paid: number; outstanding: number }) => {
  const percent = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <BalanceStat label="Total" value={total} tone="neutral" />
        <BalanceStat label="Paid so far" value={paid} tone="paid" />
        <BalanceStat label="Outstanding" value={outstanding} tone="due" />
      </div>
      <div
        role="progressbar"
        aria-label="Share of the order paid"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-amber-100"
      >
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

type PoPayStatus = NonNullable<PoPaymentInput['paymentStatus']>
const PO_PAY_STATUSES: PoPayStatus[] = ['PAID', 'PARTIALLY_PAID', 'UNDER_VERIFICATION']
const PO_PAY_STATUS_LABELS: Record<PoPayStatus, string> = {
  ...VENDOR_STATUS_LABELS,
  PAID: 'Fully paid',
}

type VendorKind = 'INVENTORY' | 'ASSET'

const VENDOR_KIND_LABELS: Record<VendorKind, string> = { INVENTORY: 'Inventory', ASSET: 'Asset' }
const VENDOR_KIND_STYLES: Record<VendorKind, string> = {
  INVENTORY: 'bg-sky-50 text-sky-700 ring-sky-200',
  ASSET: 'bg-violet-50 text-violet-700 ring-violet-200',
}

/** Tells an inventory vendor from an asset vendor in the dropdown. */
const VendorKindTag = ({ kind }: { kind: VendorKind }) => (
  <span
    className={cn(
      'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset',
      VENDOR_KIND_STYLES[kind],
    )}
  >
    {VENDOR_KIND_LABELS[kind]}
  </span>
)

/** A vendor's key in the dropdown: the same id could in principle exist as both kinds of vendor. */
const vendorKeyOf = (kind: VendorKind, id: string) => `${kind === 'ASSET' ? 'asset' : 'inventory'}:${id}`

/** What is paid: a purchase order or a completed asset service, reduced to what the form needs. */
interface Payable {
  id: string
  /** PO number, or "Repair · Laptop · SN123" for a service. */
  label: string
  detail?: string
  total: number
  paid: number
  outstanding: number
}

const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

interface PayPurchaseOrderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Opens with this order ticked (and its vendor chosen). Mount fresh for each open. */
  initialPoId?: string | null
  /** Opens with this asset service ticked (and its asset vendor chosen). Mount fresh for each open. */
  initialServiceLogId?: string | null
}

/**
 * Pay one or several purchase orders of an inventory vendor, or completed services of an asset vendor,
 * from the bank or from petty cash.
 */
const PayPurchaseOrderDialog = ({
  open,
  onOpenChange,
  initialPoId = null,
  initialServiceLogId = null,
}: PayPurchaseOrderDialogProps) => {
  const { data: posData, isLoading: ordersLoading } = usePayablePurchaseOrders()
  const orders = useMemo(() => posData?.data ?? [], [posData])
  const { data: servicesData, isLoading: servicesLoading } = usePayableAssetServices()
  const services = useMemo(() => servicesData?.data ?? [], [servicesData])
  const isLoading = ordersLoading || servicesLoading
  const { data: categoriesData } = usePettyCashCategories()
  const categories = useMemo(() => (categoriesData?.data?.categories ?? []).filter((c) => c.isActive), [categoriesData])

  const poMutation = useRecordPoPayment()
  const serviceMutation = useRecordAssetServicePayment()
  const refreshPayable = useRefreshPayablePurchaseOrders()
  const locationId = useLocationStore((s) => s.selectedLocationId) ?? ''
  const { saved, flashSaved } = useSavedFlash()

  const [pickedVendor, setPickedVendor] = useState<string | null>(null)
  const initialId = initialPoId ?? initialServiceLogId
  const [selected, setSelected] = useState<string[]>(initialId ? [initialId] : [])
  // One order by default (its items can be added to); the switch lets several orders be paid at once.
  const [multiple, setMultiple] = useState(false)
  // Fully paid settles each chosen order's balance; the other two pay the amount typed against each order.
  const [status, setStatus] = useState<PoPayStatus>('PAID')
  const [addingItems, setAddingItems] = useState(false)
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [paymentMode, setPaymentMode] = useState('NET_BANKING')
  const [funding, setFunding] = useState<VendorFundingSource>('BANK_EXTERNAL')
  const [category, setCategory] = useState<CategorySplitValue>({
    categoryId: '',
    splitEnabled: false,
    splitCategoryIds: [],
    customPercentages: false,
    percentages: {},
  })
  const [bankName, setBankName] = useState('')
  const [reference, setReference] = useState('')
  const [paymentDate, setPaymentDate] = useState(todayYmd())
  const [notes, setNotes] = useState('')
  const [invoice, setInvoice] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const vendors = useMemo(() => {
    const seen = new Map<string, { key: string; id: string; name: string; kind: VendorKind }>()
    for (const o of orders) {
      const key = vendorKeyOf('INVENTORY', o.supplierId)
      if (!seen.has(key)) seen.set(key, { key, id: o.supplierId, name: o.supplierName, kind: 'INVENTORY' })
    }
    for (const sv of services) {
      const key = vendorKeyOf('ASSET', sv.assetVendorId)
      if (!seen.has(key)) seen.set(key, { key, id: sv.assetVendorId, name: sv.assetVendorName, kind: 'ASSET' })
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind))
  }, [orders, services])

  const initialVendorKey = initialPoId
    ? (() => {
        const order = orders.find((o) => o.id === initialPoId)
        return order ? vendorKeyOf('INVENTORY', order.supplierId) : ''
      })()
    : initialServiceLogId
      ? (() => {
          const service = services.find((sv) => sv.id === initialServiceLogId)
          return service ? vendorKeyOf('ASSET', service.assetVendorId) : ''
        })()
      : ''
  const vendorKey = pickedVendor ?? initialVendorKey
  const vendor = vendors.find((v) => v.key === vendorKey)
  const kind: VendorKind = vendor?.kind ?? 'INVENTORY'
  const isAsset = kind === 'ASSET'
  // What the chosen vendor is paid for, in the words of the form.
  const noun = isAsset ? 'service' : 'purchase order'

  const vendorPayables = useMemo<Payable[]>(() => {
    if (!vendor) return []
    if (vendor.kind === 'ASSET') {
      return services
        .filter((sv) => sv.assetVendorId === vendor.id)
        .map((sv) => ({
          id: sv.id,
          label: `${titleCase(sv.serviceType)} · ${sv.assetLabel}`,
          detail: sv.completedDate ? `Completed ${format(new Date(sv.completedDate), 'dd MMM yyyy')}` : undefined,
          total: sv.total,
          paid: sv.paid,
          outstanding: sv.outstanding,
        }))
    }
    return orders
      .filter((o) => o.supplierId === vendor.id)
      .map((o) => ({ id: o.id, label: o.poNumber, total: o.total, paid: o.paid, outstanding: o.outstanding }))
  }, [vendor, orders, services])
  const chosen = vendorPayables.filter((o) => selected.includes(o.id))
  const fullyPaid = status === 'PAID'
  // A partial payment starts empty so the amount to pay is entered on purpose; the others start at the balance.
  const amountOf = (id: string, outstanding: number) =>
    fullyPaid ? String(outstanding) : (amounts[id] ?? (status === 'PARTIALLY_PAID' ? '' : String(outstanding)))
  const changeStatus = (next: PoPayStatus) => {
    setStatus(next)
    setAmounts({})
    setError(null)
  }
  const total = money(chosen.reduce((sum, o) => sum + (Number(amountOf(o.id, o.outstanding)) || 0), 0))
  const fromPettyCash = funding === 'PETTY_CASH'

  /** The amount to pay on one order: fixed at its balance when fully paid, otherwise typed, with what stays owed. */
  const amountField = (o: Payable) => {
    const value = amountOf(o.id, o.outstanding)
    const amount = Number(value) || 0
    const over = !fullyPaid && amount > o.outstanding + 0.01
    return (
      <div className="flex flex-col items-end gap-1">
        <Input
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          id={`po-amount-${o.id}`}
          aria-label={`Amount to pay on ${o.label}`}
          aria-invalid={over}
          className="h-8 w-32"
          readOnly={fullyPaid}
          value={value}
          onChange={(e) => setAmounts((a) => ({ ...a, [o.id]: e.target.value }))}
        />
        {over ? (
          <span className="text-[11px] text-red-500">Cannot exceed {formatCurrencyINR(o.outstanding)}</span>
        ) : (
          !fullyPaid &&
          amount > 0 &&
          amount < o.outstanding && (
            <span className="text-[11px] text-gray-600">
              Remaining after this payment{' '}
              <span className="font-semibold text-amber-700">{formatCurrencyINR(money(o.outstanding - amount))}</span>
            </span>
          )
        )}
      </div>
    )
  }

  const toggle = (id: string, checked: boolean) =>
    setSelected((ids) => (checked ? [...ids, id] : ids.filter((v) => v !== id)))
  const allSelected = vendorPayables.length > 0 && vendorPayables.every((o) => selected.includes(o.id))
  const someSelected = selected.length > 0 && !allSelected
  const toggleAll = (checked: boolean) => setSelected(checked ? vendorPayables.map((o) => o.id) : [])
  const changeMultiple = (on: boolean) => {
    setMultiple(on)
    // Back to one order: keep the first one that was ticked.
    if (!on) setSelected((ids) => ids.slice(0, 1))
    setError(null)
  }

  const single = !multiple ? chosen[0] : undefined
  // A purchase order shows its items (and lets more be added); a service has none.
  const { data: singleDetail, isLoading: detailLoading } = useCenterData<PurchaseOrder>(
    locationId,
    `purchase-orders/${single?.id ?? ''}`,
    {},
    !!single && !isAsset,
  )
  const { data: paymentsData } = usePurchaseOrderPayments(isAsset ? undefined : single?.id)
  const { data: servicePaymentsData } = useAssetServicePayments(isAsset ? single?.id : undefined)
  const lastPayment = (isAsset ? servicePaymentsData?.data?.payments : paymentsData?.data?.payments)?.at(-1) ?? null

  // Items can only be added while nothing has been received against the order.
  const canAddItems =
    !isAsset && !!singleDetail && singleDetail.status === 'approved' && (singleDetail.receipts?.length ?? 0) === 0

  const pickInvoice = (file: File | undefined) => {
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (!file) return
    if (!ACCEPTED_DOCUMENT_TYPES.includes(file.type))
      return setError('The invoice must be a PDF, image, Word or Excel file')
    if (file.size > MAX_DOCUMENT_BYTES) return setError('The invoice must be 20 MB or smaller')
    setError(null)
    setInvoice(file)
  }

  const submit = () => {
    if (chosen.length === 0) return setError(`Choose at least one ${noun}`)
    for (const o of chosen) {
      const amount = Number(amountOf(o.id, o.outstanding))
      if (!(amount > 0)) {
        return setError(
          status === 'PARTIALLY_PAID' ? `Enter how much to pay on ${o.label}` : `Enter an amount for ${o.label}`,
        )
      }
      if (amount > o.outstanding + 0.01) {
        return setError(
          `${o.label}: ${formatCurrencyINR(amount)} is more than the ${formatCurrencyINR(o.outstanding)} outstanding`,
        )
      }
    }
    if (fromPettyCash) {
      const message = validateCategorySplit(category, true)
      if (message) return setError(message)
    }
    setError(null)

    const payment = {
      paymentStatus: status,
      paymentMode,
      fundingSource: funding,
      ...(reference.trim() && { paymentReference: reference.trim() }),
      ...(bankName.trim() && { bankName: bankName.trim() }),
      ...(paymentDate && { paymentDate }),
      ...(notes.trim() && { notes: notes.trim() }),
      ...(fromPettyCash && category.splitEnabled
        ? {
            categoryIds: category.splitCategoryIds,
            ...(category.customPercentages && {
              categoryDistributions: category.splitCategoryIds.map((categoryId) => ({
                categoryId,
                percentage: Number(category.percentages[categoryId]),
              })),
            }),
          }
        : fromPettyCash && category.categoryId
          ? { categoryId: category.categoryId }
          : {}),
      invoice,
    }
    const options = { onSuccess: () => flashSaved(() => onOpenChange(false)) }
    const amountFor = (o: Payable) => Number(amountOf(o.id, o.outstanding))
    if (isAsset) {
      serviceMutation.mutate(
        { ...payment, serviceAllocations: chosen.map((o) => ({ serviceLogId: o.id, amount: amountFor(o) })) },
        options,
      )
    } else {
      poMutation.mutate(
        { ...payment, poAllocations: chosen.map((o) => ({ poId: o.id, amount: amountFor(o) })) },
        options,
      )
    }
  }

  const isPending = poMutation.isPending || serviceMutation.isPending

  return (
    <Dialog open={open} onOpenChange={(next) => !isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pay Purchase Orders</DialogTitle>
          <DialogDescription>
            Record a payment against one or more purchase orders, or completed asset services, of the same vendor.
            Partial payments are fine.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="po-vendor">Vendor</Label>
              <Select
                value={vendorKey}
                onValueChange={(v) => {
                  setPickedVendor(v ?? '')
                  // Another vendor may be of the other kind: start that list over.
                  setMultiple(false)
                  setSelected([])
                  setAmounts({})
                }}
              >
                <SelectTrigger id="po-vendor" className="w-full">
                  <SelectValue placeholder={isLoading ? 'Loading...' : 'Select a vendor'} />
                </SelectTrigger>
                <SelectContent>
                  {vendors.map((v) => (
                    <SelectItem key={v.key} value={v.key} label={v.name}>
                      <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <span className="truncate">{v.name}</span>
                        <VendorKindTag kind={v.kind} />
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!isLoading && vendors.length === 0 && (
                <p className="text-xs text-gray-500">
                  Nothing is waiting to be paid: no approved purchase order or completed asset service has a balance.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="po-status">Payment status</Label>
              <Select value={status} onValueChange={(v) => v && changeStatus(v as PoPayStatus)}>
                <SelectTrigger id="po-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PO_PAY_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {PO_PAY_STATUS_LABELS[st]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {vendor && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="po-order">
                  {isAsset ? (multiple ? 'Services' : 'Service') : multiple ? 'Purchase orders' : 'Purchase order'}
                </Label>
                <div className="flex items-center gap-2 text-xs text-gray-600">
                  {isAsset ? 'Select multiple services' : 'Select multiple POs'}
                  <Switch
                    checked={multiple}
                    onCheckedChange={changeMultiple}
                    aria-label={isAsset ? 'Select multiple services' : 'Select multiple POs'}
                  />
                </div>
              </div>

              {!multiple ? (
                <>
                  <Select
                    value={selected[0] ?? ''}
                    onValueChange={(v) => {
                      setSelected(v ? [v] : [])
                      setError(null)
                    }}
                  >
                    <SelectTrigger id="po-order" className="w-full">
                      <SelectValue placeholder={`Select a ${noun}`} />
                    </SelectTrigger>
                    <SelectContent>
                      {vendorPayables.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.label} · Outstanding {formatCurrencyINR(o.outstanding)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {single && (
                    <div className="space-y-3 rounded-lg border p-3">
                      <PoBalanceSummary total={single.total} paid={single.paid} outstanding={single.outstanding} />
                      {lastPayment && (
                        <p className="rounded-md bg-sky-50 px-3 py-1.5 text-xs text-sky-800">
                          Last payment{' '}
                          <span className="font-semibold">{formatCurrencyINR(Number(lastPayment.amountPaid))}</span> on{' '}
                          {format(new Date(lastPayment.paymentDate ?? lastPayment.createdAt), 'dd MMM yyyy')} via{' '}
                          {VENDOR_PAYMENT_MODE_LABELS[lastPayment.paymentMethod] ?? lastPayment.paymentMethod}
                        </p>
                      )}
                      <div className="flex flex-wrap items-start justify-between gap-3 border-t pt-3">
                        <Label htmlFor={`po-amount-${single.id}`} className="pt-1.5 text-sm font-semibold">
                          {fullyPaid ? 'Amount to pay (full balance)' : 'Amount to pay now'}
                        </Label>
                        {amountField(single)}
                      </div>

                      {!isAsset && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-gray-700">Items in this PO</span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!canAddItems}
                              onClick={() => setAddingItems(true)}
                            >
                              <PackagePlus className="mr-1.5 h-4 w-4" />
                              Add items
                            </Button>
                          </div>
                          {detailLoading && <p className="text-xs text-gray-500">Loading items...</p>}
                          {singleDetail && (
                            <ul className="divide-y rounded-md border text-xs">
                              {singleDetail.items.map((line) => (
                                <li key={line.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
                                  <span className="min-w-0 truncate font-medium">{line.itemName}</span>
                                  <span className="shrink-0 text-gray-600">
                                    {line.orderedDisplay} × {formatCurrencyINR(line.agreedPrice)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {singleDetail && !canAddItems && (
                            <p className="text-[11px] text-gray-500">
                              Items can only be added to an approved order with no stock received yet.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="divide-y rounded-lg border">
                  <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 text-sm">
                    <Checkbox
                      id="po-pick-all"
                      checked={allSelected}
                      indeterminate={someSelected}
                      onCheckedChange={(v) => toggleAll(v === true)}
                    />
                    <label htmlFor="po-pick-all" className="cursor-pointer font-medium">
                      Select all
                    </label>
                  </div>
                  {vendorPayables.map((o) => {
                    const checked = selected.includes(o.id)
                    return (
                      <div key={o.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                          <Checkbox
                            id={`po-pick-${o.id}`}
                            checked={checked}
                            onCheckedChange={(v) => toggle(o.id, v === true)}
                          />
                          <label htmlFor={`po-pick-${o.id}`} className="min-w-0 cursor-pointer">
                            <span className="block truncate font-medium">{o.label}</span>
                            {o.detail && <span className="block text-[11px] text-gray-500">{o.detail}</span>}
                            <span className="block text-[11px] text-gray-500">
                              Total <span className="font-medium text-gray-800">{formatCurrencyINR(o.total)}</span> ·
                              Paid <span className="font-medium text-emerald-700">{formatCurrencyINR(o.paid)}</span> ·
                              Outstanding{' '}
                              <span className="font-medium text-amber-700">{formatCurrencyINR(o.outstanding)}</span>
                            </span>
                          </label>
                        </div>
                        {checked && amountField(o)}
                      </div>
                    )
                  })}
                </div>
              )}
              <div className="flex justify-end text-sm">
                <span className="text-gray-600">Paying now:&nbsp;</span>
                <span className="font-semibold text-gray-900">{formatCurrencyINR(total)}</span>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="po-funding">Paid from</Label>
              <Select
                value={funding}
                onValueChange={(v) => {
                  if (!v) return
                  setFunding(v as VendorFundingSource)
                  // Petty cash is spent as cash or UPI: any other mode would be logged without lowering its balance.
                  if (v === 'PETTY_CASH' && !isBalanceMode(paymentMode)) setPaymentMode('CASH')
                }}
              >
                <SelectTrigger id="po-funding" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(FUNDING_SOURCE_LABELS) as VendorFundingSource[]).map((f) => (
                    <SelectItem key={f} value={f}>
                      {FUNDING_SOURCE_LABELS[f]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="po-mode">Payment mode</Label>
              <Select value={paymentMode} onValueChange={(v) => v && setPaymentMode(v)}>
                <SelectTrigger id="po-mode" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VENDOR_FORM_PAYMENT_MODES.filter((m) => !fromPettyCash || isBalanceMode(m)).map((m) => (
                    <SelectItem key={m} value={m}>
                      {VENDOR_PAYMENT_MODE_LABELS[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="po-date">Payment date</Label>
              <DatePicker
                id="po-date"
                value={paymentDate}
                onChange={setPaymentDate}
                maxDate={new Date()}
                clearable={false}
                className="w-full"
              />
            </div>
          </div>

          {fromPettyCash && (
            <div className="space-y-2">
              <CategorySplitPicker
                idPrefix="po"
                categories={categories}
                value={category}
                onChange={(next) => {
                  setCategory(next)
                  setError(null)
                }}
                amount={total}
                required
              />
              <p className="rounded-md bg-sky-50 px-3 py-2 text-xs text-sky-800">
                {`${formatCurrencyINR(total)} will be deducted from the petty cash balance of the chosen ${
                  category.splitEnabled ? 'categories' : 'category'
                }. Petty cash payments are made in cash or UPI; for other modes choose “Bank / external”.`}
              </p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="po-bank">Bank</Label>
              <Input id="po-bank" value={bankName} onChange={(e) => setBankName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="po-reference">Reference / transaction no.</Label>
              <Input id="po-reference" value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="po-notes">Notes</Label>
            <Textarea id="po-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Vendor invoice</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Paperclip className="mr-1.5 h-4 w-4" />
                {invoice ? 'Replace invoice' : 'Attach invoice'}
              </Button>
              {invoice && (
                <span className="flex items-center gap-1 text-xs text-gray-700">
                  <FileText className="h-4 w-4" />
                  <span className="max-w-48 truncate">{invoice.name}</span>
                  <button type="button" aria-label="Remove invoice" onClick={() => setInvoice(null)}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_DOCUMENT_TYPES.join(',')}
              className="hidden"
              onChange={(e) => pickInvoice(e.target.files?.[0])}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
              Cancel
            </Button>
            <SaveButton
              type="button"
              onClick={submit}
              saving={isPending}
              saved={saved}
              className="gap-2 bg-[#2a517c] hover:bg-[#476587] text-white"
            >
              {isPending ? 'Recording...' : `Record payment${total > 0 ? ` of ${formatCurrencyINR(total)}` : ''}`}
            </SaveButton>
          </div>
        </div>
        {addingItems && singleDetail && (
          <PurchaseOrderForm
            locationId={locationId}
            record={singleDetail}
            onClose={() => setAddingItems(false)}
            onSaved={() => {
              setAddingItems(false)
              // The order's total changed: take the new outstanding balance instead of a stale typed amount.
              if (single) setAmounts((a) => Object.fromEntries(Object.entries(a).filter(([id]) => id !== single.id)))
              refreshPayable()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

export default PayPurchaseOrderDialog
