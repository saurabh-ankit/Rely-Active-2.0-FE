import { useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { format } from 'date-fns'
import { FileText, IndianRupee, Paperclip, X } from 'lucide-react'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import { useCreatePettyCashEntry, usePettyCashCategories, useUpdatePettyCashEntry } from '@/hooks/react-query/pettyCash'
import { useVendorPaymentOptions } from '@/hooks/react-query/vendorPayment'
import { cn } from '@/lib/utils'
import BudgetHint from './approvals/BudgetHint'
import CategorySelectOptions from './CategorySelectOptions'
import { groupCategoriesByDepartment, selectedCategoryLabel } from '../categoryGroups'
import type { PettyCashEntry, PettyCashEntryInput, PettyCashPaymentMode } from '@/lib/types/pettyCash'
import {
  ACCEPTED_RECEIPT_TYPES,
  BALANCE_PAYMENT_MODES,
  MAX_RECEIPT_BYTES,
  PAYMENT_MODES,
  PAYMENT_MODE_LABELS,
  formatCurrencyINR,
} from '../constants'

const todayYmd = () => format(new Date(), 'yyyy-MM-dd')

const entrySchema = z
  .object({
    type: z.enum(['ADD', 'DEDUCT']),
    date: z.string().min(1, 'Date is required'),
    amount: z
      .string()
      .trim()
      .min(1, 'Amount is required')
      .refine((value) => Number(value) > 0, 'Amount must be greater than 0'),
    paymentMode: z.enum(['CASH', 'UPI', 'DD', 'CHEQUE', 'CARD', 'NET_BANKING', 'OTHER']),
    categoryId: z.string(),
    splitEnabled: z.boolean(),
    splitCategoryIds: z.array(z.string()),
    customPercentages: z.boolean(),
    percentages: z.record(z.string(), z.string()),
    description: z.string().trim().min(1, 'Description is required').max(1000, 'Keep it under 1000 characters'),
    referenceNumber: z.string().trim().max(100, 'Keep it under 100 characters'),
    otherThanPOVendor: z.string().trim().max(255, 'Keep it under 255 characters'),
    residentId: z.string(),
    priceToResident: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    if (values.date > todayYmd())
      ctx.addIssue({ code: 'custom', path: ['date'], message: 'Date cannot be in the future' })

    // The resident's bill price belongs to a spend, and needs a resident to bill it to.
    if (values.type === 'DEDUCT' && values.priceToResident) {
      if (!(Number(values.priceToResident) >= 0))
        ctx.addIssue({ code: 'custom', path: ['priceToResident'], message: 'Enter a valid amount' })
      if (!values.residentId) ctx.addIssue({ code: 'custom', path: ['residentId'], message: 'Resident required' })
    }

    if (!values.splitEnabled) {
      if (!values.categoryId) ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Select a category' })
      return
    }
    if (values.splitCategoryIds.length < 2) {
      ctx.addIssue({ code: 'custom', path: ['splitCategoryIds'], message: 'Select at least two categories to split' })
      return
    }
    if (values.customPercentages) {
      const total = values.splitCategoryIds.reduce((sum, id) => sum + (Number(values.percentages[id]) || 0), 0)
      const missing = values.splitCategoryIds.some((id) => !(Number(values.percentages[id]) > 0))
      if (missing || Math.abs(total - 100) > 0.01) {
        ctx.addIssue({
          code: 'custom',
          path: ['percentages'],
          message: 'Give every selected category a percentage; they must add up to 100%',
        })
      }
    }
  })

type EntryFormValues = z.infer<typeof entrySchema>

interface PettyCashEntryModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When set, edits this entry (one category only); otherwise adds a new one. Mount fresh for each open. */
  entry?: PettyCashEntry | null
}

const PettyCashEntryModal = ({ open, onOpenChange, entry }: PettyCashEntryModalProps) => {
  const isEdit = !!entry
  const { data: categoriesData } = usePettyCashCategories()
  const categories = useMemo(() => (categoriesData?.data?.categories ?? []).filter((c) => c.isActive), [categoriesData])

  const createMutation = useCreatePettyCashEntry()
  const updateMutation = useUpdatePettyCashEntry()
  const isPending = createMutation.isPending || updateMutation.isPending
  const { saved, flashSaved } = useSavedFlash()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [receipt, setReceipt] = useState<File | null>(null)
  const [receiptError, setReceiptError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<EntryFormValues>({
    resolver: zodResolver(entrySchema),
    defaultValues: {
      type: entry?.type ?? 'DEDUCT',
      date: entry ? entry.date.slice(0, 10) : todayYmd(),
      amount: entry ? String(Number(entry.amount)) : '',
      paymentMode: entry?.paymentMode ?? 'CASH',
      categoryId: entry?.categoryId ?? '',
      splitEnabled: false,
      splitCategoryIds: [],
      customPercentages: false,
      percentages: {},
      description: entry?.description ?? '',
      referenceNumber: entry?.referenceNumber ?? '',
      otherThanPOVendor: entry?.otherThanPOVendor ?? '',
      residentId: entry?.residentId ?? '',
      priceToResident: entry?.priceToResident != null ? String(Number(entry.priceToResident)) : '',
    },
  })

  const [
    type,
    paymentMode,
    splitEnabled,
    splitCategoryIds,
    customPercentages,
    percentages,
    amountText,
    residentId,
    priceText,
    categoryId,
  ] = useWatch({
    control,
    name: [
      'type',
      'paymentMode',
      'splitEnabled',
      'splitCategoryIds',
      'customPercentages',
      'percentages',
      'amount',
      'residentId',
      'priceToResident',
      'categoryId',
    ],
  })
  const { data: optionsData } = useVendorPaymentOptions(type === 'DEDUCT')
  const residents = optionsData?.data?.residents ?? []
  // A spend that is already on the resident's invoice keeps its resident and price.
  const billed = !!entry?.invoiced
  const amount = Number(amountText) || 0
  // The department the money comes from, to warn when this spend would need approval.
  const spendCategory = categories.find((c) => c.id === categoryId)

  const percentageTotal = splitCategoryIds.reduce((sum, id) => sum + (Number(percentages[id]) || 0), 0)
  const percentagesError = (errors.percentages as { message?: string } | undefined)?.message
  const doesNotMoveBalance = type === 'DEDUCT' && !BALANCE_PAYMENT_MODES.includes(paymentMode)

  const pickReceipt = (file: File | undefined) => {
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (!file) return
    if (!ACCEPTED_RECEIPT_TYPES.includes(file.type)) {
      setReceiptError('Receipt must be a PDF, JPEG, PNG or WebP file')
      return
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setReceiptError('Receipt must be 10 MB or smaller')
      return
    }
    setReceiptError(null)
    setReceipt(file)
  }

  const onSubmit = (values: EntryFormValues) => {
    const input: PettyCashEntryInput = {
      date: values.date,
      amount: Number(values.amount),
      type: values.type,
      description: values.description,
      // Money added has no payment mode, reference or vendor.
      paymentMode: values.type === 'ADD' ? 'CASH' : values.paymentMode,
      referenceNumber: values.type === 'ADD' ? '' : values.referenceNumber,
      otherThanPOVendor: values.type === 'ADD' ? '' : values.otherThanPOVendor,
      receipt,
    }
    // Money added is not billed to anyone.
    if (values.type === 'DEDUCT' && values.residentId) {
      input.residentId = values.residentId
      input.priceToResident = values.priceToResident ? Number(values.priceToResident) : ''
    } else if (isEdit) {
      input.residentId = ''
      input.priceToResident = ''
    }
    if (values.splitEnabled && !isEdit) {
      input.categoryIds = values.splitCategoryIds
      if (values.customPercentages) {
        input.categoryDistributions = values.splitCategoryIds.map((categoryId) => ({
          categoryId,
          percentage: Number(values.percentages[categoryId]),
        }))
      }
    } else {
      input.categoryId = values.categoryId
    }

    const onSuccess = () => flashSaved(() => onOpenChange(false))
    if (isEdit) updateMutation.mutate({ id: entry.id, input }, { onSuccess })
    else createMutation.mutate(input, { onSuccess })
  }

  const toggleSplitCategory = (id: string, checked: boolean) => {
    const next = checked ? [...splitCategoryIds, id] : splitCategoryIds.filter((value) => value !== id)
    setValue('splitCategoryIds', next, { shouldValidate: true })
  }

  const existingReceipt = entry?.pdfUrl ?? null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Petty Cash Entry' : 'Add Petty Cash Entry'}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Update this petty cash entry.' : 'Record money added to petty cash, or money spent from it.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <div className="space-y-2">
            <Label>Entry type</Label>
            <Controller
              control={control}
              name="type"
              render={({ field }) => (
                <div className="grid grid-cols-2 gap-2">
                  {(['ADD', 'DEDUCT'] as const).map((value) => (
                    <Button
                      key={value}
                      type="button"
                      variant="outline"
                      onClick={() => field.onChange(value)}
                      className={cn(
                        'font-semibold',
                        field.value === value &&
                          (value === 'ADD'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-50'
                            : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-50'),
                      )}
                    >
                      {value === 'ADD' ? 'Add money' : 'Deduct (spent)'}
                    </Button>
                  ))}
                </div>
              )}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pc-date">
                Date <span className="text-red-500">*</span>
              </Label>
              <Controller
                control={control}
                name="date"
                render={({ field }) => (
                  <DatePicker
                    id="pc-date"
                    value={field.value}
                    onChange={field.onChange}
                    maxDate={new Date()}
                    clearable={false}
                    className="w-full"
                  />
                )}
              />
              {errors.date && <p className="text-xs text-red-500">{errors.date.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="pc-amount">
                Amount (₹) <span className="text-red-500">*</span>
              </Label>
              <Input id="pc-amount" type="number" inputMode="decimal" min="0" step="0.01" {...register('amount')} />
              {errors.amount && <p className="text-xs text-red-500">{errors.amount.message}</p>}
              {!isEdit && type === 'DEDUCT' && !splitEnabled && (
                <BudgetHint
                  departmentId={spendCategory?.departmentId}
                  departmentName={spendCategory?.department?.name}
                  amount={amount}
                />
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label>
                Departments and Categories <span className="text-red-500">*</span>
              </Label>
              {!isEdit && (
                <div className="flex items-center gap-2 text-xs text-gray-600">
                  Split across categories
                  <Controller
                    control={control}
                    name="splitEnabled"
                    render={({ field }) => (
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        aria-label="Split across categories"
                      />
                    )}
                  />
                </div>
              )}
            </div>

            {categories.length === 0 && (
              <p className="rounded-md border border-dashed p-3 text-xs text-gray-500">
                No categories yet. Close this and use “Add Category” first.
              </p>
            )}

            {!splitEnabled ? (
              <>
                <Controller
                  control={control}
                  name="categoryId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(value) => field.onChange(value ?? '')}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select a department and category">
                          {selectedCategoryLabel(categories, field.value, entry?.category)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <CategorySelectOptions categories={categories} />
                        {/* An entry may sit in a category that has since been switched off. */}
                        {entry?.categoryId && !categories.some((c) => c.id === entry.categoryId) && (
                          <SelectItem value={entry.categoryId}>{entry.category}</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.categoryId && <p className="text-xs text-red-500">{errors.categoryId.message}</p>}
              </>
            ) : (
              <div className="space-y-2 rounded-lg border p-3">
                <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                  {groupCategoriesByDepartment(categories).map((group) => (
                    <div key={group.key} className="space-y-1.5">
                      <p className="pt-1 text-[11px] font-bold uppercase tracking-wider text-gray-400">{group.label}</p>
                      {group.categories.map((category) => {
                        const checked = splitCategoryIds.includes(category.id)
                        return (
                          <div key={category.id} className="flex items-center justify-between gap-3">
                            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(value) => toggleSplitCategory(category.id, value === true)}
                              />
                              <span className="truncate">{category.name}</span>
                            </label>
                            {checked && customPercentages && (
                              <div className="flex items-center gap-1">
                                <Input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.01"
                                  aria-label={`${category.name} percentage`}
                                  className="h-8 w-20"
                                  value={percentages[category.id] ?? ''}
                                  onChange={(e) =>
                                    setValue(
                                      'percentages',
                                      { ...percentages, [category.id]: e.target.value },
                                      { shouldValidate: true },
                                    )
                                  }
                                />
                                <span className="text-xs text-gray-500">%</span>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between border-t pt-2 text-xs text-gray-600">
                  <div className="flex items-center gap-2">
                    Custom percentages
                    <Controller
                      control={control}
                      name="customPercentages"
                      render={({ field }) => (
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          aria-label="Custom percentages"
                        />
                      )}
                    />
                  </div>
                  {customPercentages ? (
                    <span className={cn(Math.abs(percentageTotal - 100) > 0.01 && 'text-red-600')}>
                      Total {percentageTotal}%
                    </span>
                  ) : (
                    splitCategoryIds.length > 1 &&
                    amount > 0 && <span>≈ {formatCurrencyINR(amount / splitCategoryIds.length)} each</span>
                  )}
                </div>
                {errors.splitCategoryIds && <p className="text-xs text-red-500">{errors.splitCategoryIds.message}</p>}
                {percentagesError && <p className="text-xs text-red-500">{percentagesError}</p>}
              </div>
            )}
          </div>

          {/* How a spend was paid, and to whom, only matters when money goes out. */}
          {type === 'DEDUCT' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Payment mode</Label>
                  <Controller
                    control={control}
                    name="paymentMode"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={(value) => value && field.onChange(value as PettyCashPaymentMode)}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PAYMENT_MODES.map((mode) => (
                            <SelectItem key={mode} value={mode}>
                              {PAYMENT_MODE_LABELS[mode]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pc-reference">Reference number</Label>
                  <Input
                    id="pc-reference"
                    placeholder="Bill / cheque / transaction no."
                    {...register('referenceNumber')}
                  />
                  {errors.referenceNumber && <p className="text-xs text-red-500">{errors.referenceNumber.message}</p>}
                </div>
              </div>
              {doesNotMoveBalance && (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {PAYMENT_MODE_LABELS[paymentMode]} spends are recorded but do not reduce the petty cash balance. Only
                  cash and UPI do.
                </p>
              )}

              <div className="space-y-2">
                <Label htmlFor="pc-vendor">Paid to (vendor)</Label>
                <Input id="pc-vendor" placeholder="Shop or vendor name" {...register('otherThanPOVendor')} />
                {errors.otherThanPOVendor && <p className="text-xs text-red-500">{errors.otherThanPOVendor.message}</p>}
              </div>
            </>
          )}

          <div className="space-y-2">
            <Label htmlFor="pc-description">
              Description <span className="text-red-500">*</span>
            </Label>
            <Textarea id="pc-description" rows={3} placeholder="What was this for?" {...register('description')} />
            {errors.description && <p className="text-xs text-red-500">{errors.description.message}</p>}
          </div>

          <div className="space-y-2">
            <Label>Receipt</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Paperclip className="mr-1.5 h-4 w-4" />
                {receipt || existingReceipt ? 'Replace receipt' : 'Attach receipt'}
              </Button>
              {receipt ? (
                <span className="flex items-center gap-1 text-xs text-gray-700">
                  <FileText className="h-4 w-4" />
                  <span className="max-w-48 truncate">{receipt.name}</span>
                  <button type="button" aria-label="Remove receipt" onClick={() => setReceipt(null)}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ) : (
                existingReceipt && (
                  <a
                    href={existingReceipt}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-[#005390] underline"
                  >
                    View current receipt
                  </a>
                )
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_RECEIPT_TYPES.join(',')}
              className="hidden"
              onChange={(e) => pickReceipt(e.target.files?.[0])}
            />
            <p className="text-xs text-gray-500">PDF, JPEG, PNG or WebP, up to 10 MB.</p>
            {receiptError && <p className="text-xs text-red-500">{receiptError}</p>}
          </div>

          {/* Billing a spend to a resident: who, and what to charge them (cost ₹100, bill ₹120). */}
          {type === 'DEDUCT' && (
            <div className="space-y-2">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="pc-resident">
                    Resident {priceText ? <span className="text-red-500">*</span> : '(Optional)'}
                  </Label>
                  <Controller
                    control={control}
                    name="residentId"
                    render={({ field }) => (
                      <Combobox
                        items={residents}
                        value={residents.find((r) => r.id === field.value) ?? null}
                        onValueChange={(value: { id: string; name: string } | null) => field.onChange(value?.id ?? '')}
                        itemToStringLabel={(resident: { id: string; name: string }) => resident.name}
                        isItemEqualToValue={(a: { id: string }, b: { id: string }) => a.id === b.id}
                        disabled={billed}
                      >
                        <ComboboxInput
                          id="pc-resident"
                          className="h-9 w-full rounded-xl"
                          placeholder="Search to associate a resident..."
                          disabled={billed}
                          showClear
                        />
                        <ComboboxContent>
                          <ComboboxEmpty>No resident found.</ComboboxEmpty>
                          <ComboboxList>
                            {(resident: { id: string; name: string }) => (
                              <ComboboxItem key={resident.id} value={resident}>
                                {resident.name}
                              </ComboboxItem>
                            )}
                          </ComboboxList>
                        </ComboboxContent>
                      </Combobox>
                    )}
                  />
                  {errors.residentId && <p className="text-xs text-red-500">{errors.residentId.message}</p>}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="pc-price-to-resident" className="gap-1.5">
                      <IndianRupee className="h-3.5 w-3.5 text-amber-700" />
                      Price to Resident (Bill) (₹)
                    </Label>
                    {amount > 0 && (
                      <span className="text-[10px] font-normal text-gray-500">
                        Purchase Cost: {formatCurrencyINR(amount)}
                      </span>
                    )}
                  </div>
                  <Input
                    id="pc-price-to-resident"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder={amount > 0 ? `e.g. ${amount} or higher` : 'e.g. 120.00'}
                    disabled={billed}
                    {...register('priceToResident')}
                  />
                  {errors.priceToResident && <p className="text-xs text-red-500">{errors.priceToResident.message}</p>}
                </div>
              </div>
              <p className="text-xs text-gray-500">
                {billed
                  ? 'Already on the resident’s invoice, so the resident and price can no longer be changed.'
                  : residentId
                    ? `Added to ${residents.find((r) => r.id === residentId)?.name ?? 'the resident'}’s bill: the price entered, or the amount spent when left empty.`
                    : 'Pick a resident to add this spend to their bill (Ex: Cost ₹100, Bill ₹120).'}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
              Cancel
            </Button>
            <SaveButton
              type="submit"
              saving={isPending}
              saved={saved}
              className="gap-2 bg-[#2a517c] hover:bg-[#476587] text-white"
            >
              {isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Entry'}
            </SaveButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default PettyCashEntryModal
