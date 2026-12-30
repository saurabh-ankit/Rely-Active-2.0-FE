import { useMemo, useState } from 'react'
import { Controller, FormProvider, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { usePettyCashCategories } from '@/hooks/react-query/pettyCash'
import {
  useCreateVendorPayment,
  useUpdateVendorPayment,
  useVendorPaymentOptions,
  useVendorPayment,
} from '@/hooks/react-query/vendorPayment'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import type { VendorDocumentUpload, VendorPayment } from '@/lib/types/vendorPayment'
import { formatCurrencyINR } from '../../constants'
import {
  ACKNOWLEDGEMENT_LABELS,
  VENDOR_FORM_PAYMENT_MODES,
  VENDOR_PAYMENT_MODE_LABELS,
  isBalanceMode,
  cashOf,
} from '../../vendorConstants'
import BudgetHint from '../approvals/BudgetHint'
import CategorySplitPicker from '../CategorySplitPicker'
import { validateCategorySplit, type CategorySplitValue } from '../categorySplit'
import { LIMITS, decimalOnly } from '../vendor/inputFilters'
import { ChoiceButtons, DocumentsField, FieldError, FormSection, ItemFields, VendorFields } from './ExpenseFields'
import {
  filteredField,
  expenseSchema,
  money,
  paidOf,
  payableOf,
  toForm,
  toInput,
  type ExpenseFormValues,
} from './expenseForm'
import DeleteVendorPaymentDialog from '../vendor/DeleteVendorPaymentDialog'

type Resident = { id: string; name: string }

/** Where the money came from, as one choice; "not paid yet" is a bill that is still owed. */
type PaidFrom = 'PETTY_CASH' | 'BANK_EXTERNAL' | 'NOT_PAID'
const PAID_FROM: Array<{ value: PaidFrom; label: string }> = [
  { value: 'PETTY_CASH', label: 'Petty cash' },
  { value: 'BANK_EXTERNAL', label: 'Bank' },
  { value: 'NOT_PAID', label: 'Not paid yet' },
]
const PAID_LABELS = { PAID: 'In full', PARTIALLY_PAID: 'In part', UNDER_VERIFICATION: 'Under verification' }

interface ExpenseModalProps {
  onClose: () => void
  /** When set, edits this expense; otherwise adds a new one. Mount fresh for each open. */
  record?: VendorPayment | null
}

/**
 * Every spend is entered here, big or small: how much, what for, which category and where the money came from.
 * Vendor, resident and bill details stay folded away until they are needed.
 */
const ExpenseModal = ({ onClose, record }: ExpenseModalProps) => {
  const isEdit = !!record
  const { data: categoriesData } = usePettyCashCategories()
  const categories = useMemo(() => (categoriesData?.data?.categories ?? []).filter((c) => c.isActive), [categoriesData])
  const { data: optionsData } = useVendorPaymentOptions()
  const vendors = optionsData?.data?.vendors ?? []
  const residents: Resident[] = optionsData?.data?.residents ?? []

  const createMutation = useCreateVendorPayment()
  const updateMutation = useUpdateVendorPayment()
  const isPending = createMutation.isPending || updateMutation.isPending
  const { saved, flashSaved } = useSavedFlash()

  const initialCategory = record?.categoryId ?? ''
  const [category, setCategory] = useState<CategorySplitValue>({
    categoryId: initialCategory,
    splitEnabled: false,
    splitCategoryIds: [],
    customPercentages: false,
    percentages: {},
  })
  const [categoryError, setCategoryError] = useState<string | undefined>()
  const [newDocs, setNewDocs] = useState<VendorDocumentUpload[]>([])
  const [removedDocIds, setRemovedDocIds] = useState<string[]>([])

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: toForm(record),
    mode: 'onTouched',
  })
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = form
  const [itemised, amountText, lineItems, status, paidText, paymentMode, fundingSource, residentId, vendorName] =
    useWatch({
      control,
      name: [
        'itemised',
        'amount',
        'lineItems',
        'paymentStatus',
        'paidAmount',
        'paymentMode',
        'fundingSource',
        'residentId',
        'vendorName',
      ],
    })

  const [vendorOpen, setVendorOpen] = useState(isEdit && (!!vendorName || !!record.supplierId))
  const [residentOpen, setResidentOpen] = useState(!!record?.residentId)
  const [moreOpen, setMoreOpen] = useState(
    !!(record?.billNumber || record?.referenceNumber || record?.bankName || record?.remarks),
  )
  // Until someone types another price, a resident is billed what was spent.
  const [ownCharge, setOwnCharge] = useState(!!record?.residentId)

  const payable = payableOf({ itemised, amount: amountText, lineItems })
  const paid = paidOf({ paymentStatus: status, paidAmount: paidText }, payable)
  const paidFrom: PaidFrom = status === 'UNPAID' ? 'NOT_PAID' : fundingSource
  const alreadyPaid = record ? Number(record.paidAmount) : 0
  // An expense that was paid in full is corrected as a whole; one still owed takes further payments.
  const correcting = record?.paymentStatus === 'PAID'
  const categoryTouched = category.splitEnabled || category.categoryId !== initialCategory
  const newMoney = money(Math.max(0, paid - alreadyPaid))
  const sourceChanged =
    !!record && (fundingSource !== record.fundingSource || paymentMode !== toForm(record).paymentMode)
  const spending = correcting && (newMoney > 0 || categoryTouched || sourceChanged) ? paid : newMoney
  const payCategory = categories.find((c) => c.id === category.categoryId)
  const vendorNeeded = status !== 'PAID'
  const vendorErrors = !!(errors.supplierId || errors.vendorName || errors.vendorPhone || errors.vendorEmail)
  const moreErrors = !!(errors.paymentDate || errors.billNumber || errors.referenceNumber || errors.remarks)
  const billed = !!record?.invoiced

  /** The petty cash this expense may use: what the category holds, plus what the expense itself took from it. */
  const cash = () => {
    if (!payCategory || fundingSource !== 'PETTY_CASH' || !isBalanceMode(paymentMode)) return null
    const held = cashOf(payCategory)
    const own =
      correcting && !categoryTouched && record.fundingSource === 'PETTY_CASH' && isBalanceMode(record.paymentMode)
    return held && own ? { ...held, balance: money(held.balance + alreadyPaid) } : held
  }

  const choosePaidFrom = (value: PaidFrom) => {
    if (value === 'NOT_PAID') return setValue('paymentStatus', 'UNPAID')
    if (status === 'UNPAID') setValue('paymentStatus', 'PAID')
    if (value === fundingSource) return
    setValue('fundingSource', value)
    // Petty cash leaves the box as cash or UPI; the bank's usual way is a transfer.
    if (value === 'PETTY_CASH' && !isBalanceMode(paymentMode)) setValue('paymentMode', 'CASH')
    if (value === 'BANK_EXTERNAL' && paymentMode === 'CASH') setValue('paymentMode', 'NET_BANKING')
  }
  const modes: string[] = VENDOR_FORM_PAYMENT_MODES.filter((m) => fundingSource !== 'PETTY_CASH' || isBalanceMode(m))
  if (!modes.includes(paymentMode)) modes.push(paymentMode)

  const toggleItems = () => {
    if (itemised) setValue('amount', payable > 0 ? String(payable) : '')
    else if (lineItems.length === 1 && !lineItems[0]?.unitPrice) setValue('lineItems.0.unitPrice', amountText)
    setValue('itemised', !itemised)
  }

  const submit = (v: ExpenseFormValues) => {
    // Money paid, from petty cash or the bank, is booked to a category; an unpaid bill may leave it open.
    const message = validateCategorySplit(category, newMoney > 0)
    setCategoryError(message)
    if (message) return

    const input = toInput(ownCharge ? v : { ...v, residentCharge: String(payable) }, record, newDocs)
    // On an edit the category is only sent when it was touched.
    if (!isEdit || categoryTouched) {
      if (category.splitEnabled) {
        input.categoryIds = category.splitCategoryIds
        if (category.customPercentages) {
          input.categoryDistributions = category.splitCategoryIds.map((categoryId) => ({
            categoryId,
            percentage: Number(category.percentages[categoryId]),
          }))
        }
      } else if (category.categoryId) input.categoryId = category.categoryId
    }
    if (isEdit && removedDocIds.length) input.removedDocIds = removedDocIds

    const onSuccess = () => flashSaved(onClose)
    if (isEdit) updateMutation.mutate({ id: record.id, input }, { onSuccess })
    else createMutation.mutate(input, { onSuccess })
  }
  // The category is checked together with the fields, so everything missing is flagged at once.
  const onInvalid = () => setCategoryError(validateCategorySplit(category, newMoney > 0))

  return (
    <Dialog open onOpenChange={(next) => !next && !isPending && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit Expense · ${record.paymentNumber}` : 'Add Expense'}</DialogTitle>
          <DialogDescription>
            {!isEdit
              ? 'Anything the property spent money on, or was billed for.'
              : correcting
                ? 'Correct what was entered. The cash log follows.'
                : 'Update the bill, or record a further payment against it.'}
          </DialogDescription>
        </DialogHeader>

        <FormProvider {...form}>
          <form onSubmit={handleSubmit(submit, onInvalid)} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="vp-amount">
                    Amount (₹) <span className="text-red-500">*</span>
                  </Label>
                  <button
                    type="button"
                    onClick={toggleItems}
                    className="text-xs font-medium text-[#005390] hover:underline"
                  >
                    {itemised ? 'Enter one amount' : 'List items'}
                  </button>
                </div>
                {itemised ? (
                  <p id="vp-amount" className="flex h-9 items-center text-sm font-semibold text-gray-900">
                    {formatCurrencyINR(payable)}
                  </p>
                ) : (
                  <Input id="vp-amount" inputMode="decimal" {...filteredField(form, 'amount', decimalOnly(10))} />
                )}
                {!itemised && <FieldError message={errors.amount?.message} />}
              </div>
              <div className="space-y-2">
                <Label htmlFor="vp-date">
                  Date <span className="text-red-500">*</span>
                </Label>
                <Controller
                  control={control}
                  name="expenseDate"
                  render={({ field }) => (
                    <DatePicker
                      id="vp-date"
                      value={field.value}
                      onChange={field.onChange}
                      maxDate={new Date()}
                      clearable={false}
                      className="w-full"
                    />
                  )}
                />
                <FieldError message={errors.expenseDate?.message} />
              </div>
            </div>
            {itemised && <ItemFields />}

            <div className="space-y-2">
              <Label htmlFor="vp-particulars">
                What was it for? <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="vp-particulars"
                rows={2}
                placeholder="e.g. Cleaning supplies"
                maxLength={LIMITS.particulars}
                {...register('particulars')}
              />
              <FieldError message={errors.particulars?.message} />
            </div>

            <div className="space-y-2">
              <CategorySplitPicker
                idPrefix="vp"
                categories={categories}
                value={category}
                onChange={(next) => {
                  setCategory(next)
                  setCategoryError(undefined)
                }}
                amount={spending || payable}
                legacyCategory={record?.categoryId ? { id: record.categoryId, name: record.categoryName } : null}
                required={newMoney > 0}
                error={categoryError}
              />
              {isEdit && !record.categoryId && (
                <p className="text-xs text-gray-500">Currently: {record.categoryName}. Pick a category to change it.</p>
              )}
            </div>

            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-medium">Paid from</legend>
              <ChoiceButtons options={PAID_FROM} value={paidFrom} onChange={choosePaidFrom} />
              {status !== 'UNPAID' && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="vp-mode">Payment mode</Label>
                    <Controller
                      control={control}
                      name="paymentMode"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                          <SelectTrigger id="vp-mode" className="w-full">
                            <SelectValue>{VENDOR_PAYMENT_MODE_LABELS[field.value] ?? field.value}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {modes.map((m) => (
                              <SelectItem key={m} value={m}>
                                {VENDOR_PAYMENT_MODE_LABELS[m] ?? m}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="vp-status">Paid</Label>
                    <Controller
                      control={control}
                      name="paymentStatus"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                          <SelectTrigger id="vp-status" className="w-full">
                            <SelectValue>{PAID_LABELS[status]}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.keys(PAID_LABELS) as Array<keyof typeof PAID_LABELS>).map((s) => (
                              <SelectItem key={s} value={s}>
                                {PAID_LABELS[s]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  {status !== 'PAID' && (
                    <div className="space-y-2">
                      <Label htmlFor="vp-paid">
                        Paid so far (₹) {status === 'PARTIALLY_PAID' && <span className="text-red-500">*</span>}
                      </Label>
                      <Input id="vp-paid" inputMode="decimal" {...filteredField(form, 'paidAmount', decimalOnly(10))} />
                      {paid > 0 && paid < payable && (
                        <p className="text-xs text-gray-600">
                          Still owed:{' '}
                          <span className="font-semibold text-amber-700">
                            {formatCurrencyINR(money(payable - paid))}
                          </span>
                        </p>
                      )}
                      <FieldError message={errors.paidAmount?.message} />
                    </div>
                  )}
                </div>
              )}
              {!category.splitEnabled && spending > 0 && (
                <BudgetHint
                  departmentId={payCategory?.departmentId}
                  departmentName={payCategory?.department?.name}
                  amount={spending}
                  cash={cash()}
                />
              )}
              {isEdit && !correcting && newMoney > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="vp-payment-note">Note for this payment of {formatCurrencyINR(newMoney)}</Label>
                  <Input
                    id="vp-payment-note"
                    placeholder="Shown in the payment history"
                    maxLength={LIMITS.paymentNote}
                    {...register('newPaymentDescription')}
                  />
                </div>
              )}
            </fieldset>

            <DocumentsField
              existing={(record?.documents ?? []).filter((d) => !removedDocIds.includes(d.id))}
              onRemoveExisting={(id) => setRemovedDocIds((ids) => [...ids, id])}
              added={newDocs}
              onChange={setNewDocs}
            />

            <div className="space-y-2">
              <FormSection
                title={vendorNeeded ? 'Who is owed' : 'Vendor'}
                hint="Optional: who was paid"
                open={vendorOpen || vendorNeeded || vendorErrors}
                onToggle={vendorNeeded ? undefined : () => setVendorOpen((o) => !o)}
              >
                <VendorFields vendors={vendors} record={record} required={vendorNeeded} />
              </FormSection>

              <FormSection
                title="Bill a resident"
                hint="Optional: add this to someone’s bill"
                open={residentOpen}
                onToggle={() => setResidentOpen((o) => !o)}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="vp-resident">Resident</Label>
                    <Controller
                      control={control}
                      name="residentId"
                      render={({ field }) => (
                        <Combobox
                          items={residents}
                          value={residents.find((r) => r.id === field.value) ?? null}
                          onValueChange={(value: Resident | null) => field.onChange(value?.id ?? '')}
                          itemToStringLabel={(r: Resident) => r.name}
                          isItemEqualToValue={(a: Resident, b: Resident) => a.id === b.id}
                          disabled={billed}
                        >
                          <ComboboxInput
                            id="vp-resident"
                            className="h-9 w-full rounded-xl"
                            placeholder="Search a resident..."
                            disabled={billed}
                            showClear
                          />
                          <ComboboxContent>
                            <ComboboxEmpty>No resident found.</ComboboxEmpty>
                            <ComboboxList>
                              {(r: Resident) => (
                                <ComboboxItem key={r.id} value={r}>
                                  {r.name}
                                </ComboboxItem>
                              )}
                            </ComboboxList>
                          </ComboboxContent>
                        </Combobox>
                      )}
                    />
                  </div>
                  {residentId && (
                    <div className="space-y-2">
                      <Label htmlFor="vp-resident-charge">Charge to resident (₹)</Label>
                      <Controller
                        control={control}
                        name="residentCharge"
                        render={({ field }) => (
                          <Input
                            id="vp-resident-charge"
                            inputMode="decimal"
                            disabled={billed}
                            value={ownCharge ? field.value : payable > 0 ? String(payable) : ''}
                            onChange={(e) => {
                              setOwnCharge(true)
                              field.onChange(decimalOnly(10)(e.target.value))
                            }}
                          />
                        )}
                      />
                      <FieldError message={errors.residentCharge?.message} />
                    </div>
                  )}
                </div>
                {residentId && (
                  <p className="text-xs text-gray-500">
                    {billed
                      ? 'Already on the resident’s invoice, so the resident and charge can no longer be changed.'
                      : 'Added to the resident’s bill on the expense date, plus GST if it applies. Clear the charge to bill nothing.'}
                    {paidFrom === 'PETTY_CASH' &&
                      ' When they pay, the charge without GST goes back to the petty cash category.'}
                  </p>
                )}
              </FormSection>

              <FormSection
                title="More details"
                hint="Bill number, reference, remarks"
                open={moreOpen || moreErrors}
                onToggle={() => setMoreOpen((o) => !o)}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="vp-bill">Bill number</Label>
                    <Input id="vp-bill" maxLength={LIMITS.billNumber} {...register('billNumber')} />
                    <FieldError message={errors.billNumber?.message} />
                  </div>
                  {status !== 'UNPAID' && (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="vp-payment-date">Payment date</Label>
                        <Controller
                          control={control}
                          name="paymentDate"
                          render={({ field }) => (
                            <DatePicker
                              id="vp-payment-date"
                              value={field.value}
                              onChange={field.onChange}
                              maxDate={new Date()}
                              placeholder={isEdit ? 'Today' : 'Same day'}
                              className="w-full"
                            />
                          )}
                        />
                        <FieldError message={errors.paymentDate?.message} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="vp-reference">Reference / transaction no.</Label>
                        <Input id="vp-reference" maxLength={LIMITS.reference} {...register('referenceNumber')} />
                        <FieldError message={errors.referenceNumber?.message} />
                      </div>
                      {fundingSource === 'BANK_EXTERNAL' && (
                        <div className="space-y-2">
                          <Label htmlFor="vp-bank">Bank</Label>
                          <Input id="vp-bank" maxLength={LIMITS.bank} {...register('bankName')} />
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor="vp-ack">Payment acknowledgement</Label>
                        <Controller
                          control={control}
                          name="acknowledgementChannel"
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                              <SelectTrigger id="vp-ack" className="w-full">
                                <SelectValue>{ACKNOWLEDGEMENT_LABELS[field.value]}</SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {(['NOT_SHARED', 'MANUAL', 'OTHER'] as const).map((c) => (
                                  <SelectItem key={c} value={c}>
                                    {ACKNOWLEDGEMENT_LABELS[c]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                    </>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vp-remarks">Remarks</Label>
                  <Textarea id="vp-remarks" rows={2} maxLength={LIMITS.remarks} {...register('remarks')} />
                  <FieldError message={errors.remarks?.message} />
                </div>
              </FormSection>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
                Cancel
              </Button>
              <SaveButton
                type="submit"
                saving={isPending}
                saved={saved}
                className="gap-2 bg-[#2a517c] hover:bg-[#476587] text-white"
              >
                {isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Expense'}
              </SaveButton>
            </div>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  )
}

interface ExpenseOfEntryProps {
  expenseId: string
  action: 'edit' | 'delete'
  onClose: () => void
}

/** Opens the expense behind a cash log row: a spend is changed as an expense, never as a row alone. */
export const ExpenseOfEntry = ({ expenseId, action, onClose }: ExpenseOfEntryProps) => {
  const { data, isFetchedAfterMount, isError } = useVendorPayment(expenseId)
  const record = isFetchedAfterMount ? data?.data : undefined

  if (!record || isError) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Expense</DialogTitle>
            <DialogDescription>{isError ? 'This expense could not be opened.' : 'Loading…'}</DialogDescription>
          </DialogHeader>
          {isError && (
            <div className="flex justify-end">
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    )
  }
  return action === 'edit' ? (
    <ExpenseModal record={record} onClose={onClose} />
  ) : (
    <DeleteVendorPaymentDialog record={record} onClose={onClose} />
  )
}

export default ExpenseModal
