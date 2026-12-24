import { useMemo, useRef, useState } from 'react'
import { Controller, useFieldArray, useForm, useWatch, type Path } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { format } from 'date-fns'
import { FileText, Paperclip, Plus, Trash2, X } from 'lucide-react'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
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
} from '@/hooks/react-query/vendorPayment'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import type {
  VendorAcknowledgementChannel,
  VendorDocumentType,
  VendorDocumentUpload,
  VendorFundingSource,
  VendorPayment,
  VendorPaymentInput,
  VendorPaymentStatus,
} from '@/lib/types/vendorPayment'
import { formatCurrencyINR } from '../../constants'
import {
  ACCEPTED_DOCUMENT_TYPES,
  ACKNOWLEDGEMENT_LABELS,
  DOCUMENT_TYPE_LABELS,
  FUNDING_SOURCE_LABELS,
  MAX_DOCUMENTS,
  MAX_DOCUMENT_BYTES,
  VENDOR_FORM_PAYMENT_MODES,
  VENDOR_PAYMENT_MODE_LABELS,
  VENDOR_STATUSES,
  VENDOR_STATUS_LABELS,
  isBalanceMode,
} from '../../vendorConstants'
import BudgetHint from '../approvals/BudgetHint'
import CategorySplitPicker from '../CategorySplitPicker'
import { LIMITS, MAX_AMOUNT, decimalOnly, digitsOnly } from './inputFilters'
import { validateCategorySplit, type CategorySplitValue } from '../categorySplit'

const todayYmd = () => format(new Date(), 'yyyy-MM-dd')
const money = (value: number) => Math.round(value * 100) / 100

// Required checks live in superRefine below, so every missing field is flagged at once.
const lineSchema = z.object({
  itemName: z.string().trim().max(LIMITS.itemName, `Keep it under ${LIMITS.itemName} characters`),
  quantity: z.string().trim(),
  unitPrice: z.string().trim(),
})

const expenseSchema = z
  .object({
    expenseDate: z.string().min(1, 'Date is required'),
    vendorMode: z.enum(['REGISTERED', 'DIRECT']),
    supplierId: z.string(),
    vendorName: z.string().trim().max(LIMITS.name, `Keep it under ${LIMITS.name} characters`),
    vendorPhone: z.string().trim(),
    vendorEmail: z.string().trim().max(LIMITS.email, `Keep it under ${LIMITS.email} characters`),
    vendorAddress: z.string().trim().max(LIMITS.address, `Keep it under ${LIMITS.address} characters`),
    residentId: z.string(),
    residentCharge: z.string().trim(),
    particulars: z
      .string()
      .trim()
      .min(1, 'Particulars are required')
      .max(LIMITS.particulars, `Keep it under ${LIMITS.particulars} characters`),
    billNumber: z.string().trim().max(LIMITS.billNumber, `Keep it under ${LIMITS.billNumber} characters`),
    lineItems: z.array(lineSchema).min(1, 'Add at least one item'),
    paymentStatus: z.enum(['UNPAID', 'PARTIALLY_PAID', 'UNDER_VERIFICATION', 'PAID']),
    paidAmount: z.string().trim(),
    paymentMode: z.string(),
    fundingSource: z.enum(['BANK_EXTERNAL', 'PETTY_CASH']),
    bankName: z.string().trim().max(LIMITS.bank, `Keep it under ${LIMITS.bank} characters`),
    referenceNumber: z.string().trim().max(LIMITS.reference, `Keep it under ${LIMITS.reference} characters`),
    paymentDate: z.string(),
    newPaymentDescription: z.string().trim().max(LIMITS.paymentNote, `Keep it under ${LIMITS.paymentNote} characters`),
    remarks: z.string().trim().max(LIMITS.remarks, `Keep it under ${LIMITS.remarks} characters`),
    acknowledgementChannel: z.enum(['NOT_SHARED', 'MANUAL', 'OTHER']),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string | (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path: Array.isArray(path) ? path : [path], message })
    if (v.expenseDate > todayYmd()) issue('expenseDate', 'Date cannot be in the future')
    if (v.vendorMode === 'REGISTERED' && !v.supplierId) issue('supplierId', 'Select a vendor')
    if (v.vendorMode === 'DIRECT' && !v.vendorName) issue('vendorName', 'Vendor name is required')
    if (v.vendorMode === 'DIRECT') {
      if (v.vendorPhone && !/^\d{10}$/.test(v.vendorPhone)) issue('vendorPhone', 'Enter a 10-digit phone number')
      if (v.vendorEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.vendorEmail))
        issue('vendorEmail', 'Enter a valid email')
    }
    if (v.residentId && v.residentCharge) {
      if (!(Number(v.residentCharge) >= 0)) issue('residentCharge', 'Enter a valid amount')
      else if (Number(v.residentCharge) > MAX_AMOUNT) issue('residentCharge', 'That amount is too large')
    }
    if (v.paymentDate && v.paymentDate > todayYmd()) issue('paymentDate', 'Payment date cannot be in the future')

    const payable = v.lineItems.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0)
    v.lineItems.forEach((l, i) => {
      if (!l.itemName) issue(['lineItems', i, 'itemName'], 'Item name is required')
      if (!l.quantity) issue(['lineItems', i, 'quantity'], 'Quantity is required')
      else if (!(Number(l.quantity) > 0)) issue(['lineItems', i, 'quantity'], 'Quantity must be above 0')
      if (!l.unitPrice) issue(['lineItems', i, 'unitPrice'], 'Unit price is required')
      else if (!(Number(l.unitPrice) >= 0)) issue(['lineItems', i, 'unitPrice'], 'Enter a valid price')
    })
    // Missing or invalid item fields are flagged under each item; the total is only checked once they are filled.
    if (!v.lineItems.some((l) => !l.itemName || !l.quantity || !l.unitPrice) && payable <= 0) {
      issue('lineItems', 'The total payable must be above 0')
    } else if (payable > MAX_AMOUNT) {
      issue('lineItems', 'The total payable is too large')
    }
    if (v.paymentStatus === 'PARTIALLY_PAID') {
      const paid = Number(v.paidAmount)
      if (!(paid > 0)) issue('paidAmount', 'Enter the amount paid so far')
      else if (paid > payable + 0.01) issue('paidAmount', 'Paid amount cannot exceed the payable amount')
    }
    if (v.paymentStatus === 'UNDER_VERIFICATION' && v.paidAmount && Number(v.paidAmount) > payable + 0.01) {
      issue('paidAmount', 'Paid amount cannot exceed the payable amount')
    }
  })

type ExpenseFormValues = z.infer<typeof expenseSchema>

interface VendorExpenseModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When set, edits this record; otherwise adds a new one. Mount fresh for each open. */
  record?: VendorPayment | null
}

const toForm = (record: VendorPayment | null | undefined): ExpenseFormValues => ({
  expenseDate: record ? record.expenseDate.slice(0, 10) : todayYmd(),
  vendorMode: record?.supplierId ? 'REGISTERED' : 'DIRECT',
  supplierId: record?.supplierId ?? '',
  vendorName: record && !record.supplierId ? record.vendorName : '',
  vendorPhone: record && !record.supplierId ? (record.vendorPhone ?? '') : '',
  vendorEmail: record && !record.supplierId ? (record.vendorEmail ?? '') : '',
  vendorAddress: record && !record.supplierId ? (record.vendorAddress ?? '') : '',
  residentId: record?.residentId ?? '',
  residentCharge: record?.residentCharge != null ? String(Number(record.residentCharge)) : '',
  particulars: record?.particulars ?? '',
  billNumber: record?.billNumber ?? '',
  lineItems: record?.lineItems?.length
    ? record.lineItems.map((l) => ({
        itemName: l.itemName,
        quantity: String(Number(l.quantity)),
        unitPrice: String(Number(l.unitPrice)),
      }))
    : [{ itemName: '', quantity: '1', unitPrice: '' }],
  paymentStatus: record?.paymentStatus ?? 'UNPAID',
  paidAmount: record && Number(record.paidAmount) > 0 ? String(Number(record.paidAmount)) : '',
  paymentMode: record?.paymentMode && record.paymentMode !== 'PETTY_CASH' ? record.paymentMode : 'CASH',
  fundingSource: record?.fundingSource ?? 'BANK_EXTERNAL',
  bankName: record?.bankName ?? '',
  referenceNumber: record?.referenceNumber ?? '',
  paymentDate: record?.paymentDate ? record.paymentDate.slice(0, 10) : '',
  newPaymentDescription: '',
  remarks: record?.remarks ?? '',
  acknowledgementChannel:
    record?.acknowledgementChannel === 'MANUAL' || record?.acknowledgementChannel === 'OTHER'
      ? record.acknowledgementChannel
      : 'NOT_SHARED',
})

const VendorExpenseModal = ({ open, onOpenChange, record }: VendorExpenseModalProps) => {
  const isEdit = !!record
  const { data: categoriesData } = usePettyCashCategories()
  const categories = useMemo(() => (categoriesData?.data?.categories ?? []).filter((c) => c.isActive), [categoriesData])
  const { data: optionsData } = useVendorPaymentOptions()
  const vendors = optionsData?.data?.vendors ?? []
  const residents = optionsData?.data?.residents ?? []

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

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [newDocs, setNewDocs] = useState<VendorDocumentUpload[]>([])
  const [removedDocIds, setRemovedDocIds] = useState<string[]>([])
  const [docError, setDocError] = useState<string | null>(null)
  const existingDocs = (record?.documents ?? []).filter((d) => !removedDocIds.includes(d.id))

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: toForm(record),
    mode: 'onTouched',
  })
  /** Registers a field that only ever holds what `filter` lets through, whether typed or pasted. */
  const filtered = (name: Path<ExpenseFormValues>, filter: (value: string) => string) =>
    register(name, {
      onChange: (event: { target: HTMLInputElement }) => {
        const next = filter(event.target.value)
        if (next === event.target.value) return
        event.target.value = next
        setValue(name, next as never, { shouldDirty: true })
      },
    })
  const { fields, append, remove } = useFieldArray({ control, name: 'lineItems' })

  const [vendorMode, lineItems, status, paidText, paymentMode, fundingSource, residentId] = useWatch({
    control,
    name: ['vendorMode', 'lineItems', 'paymentStatus', 'paidAmount', 'paymentMode', 'fundingSource', 'residentId'],
  })

  const payable = money(lineItems.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0))
  const paid = status === 'PAID' ? payable : status === 'UNPAID' ? 0 : money(Number(paidText) || 0)
  const overpaid = paid > payable + 0.01
  const alreadyPaid = record ? Number(record.paidAmount) : 0
  const newMoney = money(Math.max(0, paid - alreadyPaid))
  const showPaymentFields = status !== 'UNPAID'
  const fromPettyCash = fundingSource === 'PETTY_CASH' && newMoney > 0
  const drawsBalance = fromPettyCash && isBalanceMode(paymentMode)

  const pickDocuments = (files: FileList | null) => {
    // Copy the files first: clearing the input (so the same file can be picked again) empties its FileList.
    const picked = files ? Array.from(files) : []
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (!picked.length) return
    const next = [...newDocs]
    for (const file of picked) {
      if (!ACCEPTED_DOCUMENT_TYPES.includes(file.type)) {
        setDocError(`"${file.name}" is not a supported file (PDF, image, Word or Excel)`)
        return
      }
      if (file.size > MAX_DOCUMENT_BYTES) {
        setDocError(`"${file.name}" is larger than 20 MB`)
        return
      }
      next.push({ file, documentType: 'BILL', documentName: file.name })
    }
    if (next.length + existingDocs.length > MAX_DOCUMENTS) {
      setDocError(`At most ${MAX_DOCUMENTS} documents per expense`)
      return
    }
    setDocError(null)
    setNewDocs(next)
  }

  const onSubmit = (v: ExpenseFormValues) => {
    // A petty cash payment needs a category to book against; a bank payment may leave it open.
    const needsCategory = v.fundingSource === 'PETTY_CASH' && paid - alreadyPaid > 0
    const message = validateCategorySplit(category, needsCategory)
    setCategoryError(message)
    if (message) return

    const input: VendorPaymentInput = {
      expenseDate: v.expenseDate,
      particulars: v.particulars,
      billNumber: v.billNumber,
      lineItems: v.lineItems.map((l) => {
        const quantity = Number(l.quantity)
        const unitPrice = Number(l.unitPrice)
        return {
          itemName: l.itemName || v.particulars.slice(0, 255),
          quantity,
          unitPrice,
          payableAmount: money(quantity * unitPrice),
        }
      }),
      paymentStatus: v.paymentStatus as VendorPaymentStatus,
      paidAmount: paid,
      paymentMode: v.paymentMode,
      fundingSource: v.fundingSource as VendorFundingSource,
      bankName: v.bankName,
      referenceNumber: v.referenceNumber,
      remarks: v.remarks,
      newPaymentDescription: v.newPaymentDescription,
      acknowledgementChannel: v.acknowledgementChannel as Extract<
        VendorAcknowledgementChannel,
        'NOT_SHARED' | 'MANUAL' | 'OTHER'
      >,
      documents: newDocs,
    }
    if (v.paymentDate) input.paymentDate = v.paymentDate
    else if (isEdit) input.paymentDate = ''

    if (v.vendorMode === 'REGISTERED') {
      input.supplierId = v.supplierId
    } else {
      input.vendorName = v.vendorName
      input.vendorPhone = v.vendorPhone
      input.vendorEmail = v.vendorEmail
      input.vendorAddress = v.vendorAddress
      if (isEdit) input.supplierId = ''
    }
    if (v.residentId) input.residentId = v.residentId
    else if (isEdit) input.residentId = ''
    input.residentCharge = v.residentCharge ? Number(v.residentCharge) : ''

    // On an edit the category is only sent when it was touched.
    const categoryTouched = !isEdit || category.splitEnabled || category.categoryId !== initialCategory
    if (categoryTouched) {
      if (category.splitEnabled) {
        input.categoryIds = category.splitCategoryIds
        if (category.customPercentages) {
          input.categoryDistributions = category.splitCategoryIds.map((categoryId) => ({
            categoryId,
            percentage: Number(category.percentages[categoryId]),
          }))
        }
      } else if (category.categoryId) {
        input.categoryId = category.categoryId
      }
    }
    if (isEdit && removedDocIds.length) input.removedDocIds = removedDocIds

    const onSuccess = () => flashSaved(() => onOpenChange(false))
    if (isEdit) updateMutation.mutate({ id: record.id, input }, { onSuccess })
    else createMutation.mutate(input, { onSuccess })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit Vendor Expense · ${record.paymentNumber}` : 'Add Vendor Expense'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update the bill, or record a further payment against it.'
              : 'Record a bill from a vendor and, if already paid, how it was paid.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          {/* Vendor */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-gray-900">Vendor</h4>
            <div className="grid grid-cols-2 gap-2">
              {(['REGISTERED', 'DIRECT'] as const).map((mode) => (
                <Button
                  key={mode}
                  type="button"
                  variant="outline"
                  onClick={() => setValue('vendorMode', mode, { shouldValidate: true })}
                  className={vendorMode === mode ? 'border-[#2a517c] bg-[#2a517c]/5 text-[#2a517c]' : ''}
                >
                  {mode === 'REGISTERED' ? 'Registered vendor' : 'Direct vendor'}
                </Button>
              ))}
            </div>
            {vendorMode === 'REGISTERED' ? (
              <div className="space-y-2">
                <Label htmlFor="vp-supplier">
                  Vendor <span className="text-red-500">*</span>
                </Label>
                <Controller
                  control={control}
                  name="supplierId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(v) => field.onChange(v ?? '')}>
                      <SelectTrigger id="vp-supplier" className="w-full">
                        <SelectValue placeholder="Select a vendor" />
                      </SelectTrigger>
                      <SelectContent>
                        {vendors.map((vendor) => (
                          <SelectItem key={vendor.id} value={vendor.id}>
                            {vendor.name}
                          </SelectItem>
                        ))}
                        {record?.supplierId && !vendors.some((v) => v.id === record.supplierId) && (
                          <SelectItem value={record.supplierId}>{record.vendorName}</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  )}
                />
                {vendors.length === 0 && (
                  <p className="text-xs text-gray-500">
                    No vendors are linked to this property yet. Use a direct vendor instead.
                  </p>
                )}
                {errors.supplierId && <p className="text-xs text-red-500">{errors.supplierId.message}</p>}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="vp-vendor-name">
                    Vendor name <span className="text-red-500">*</span>
                  </Label>
                  <Input id="vp-vendor-name" maxLength={LIMITS.name} {...register('vendorName')} />
                  {errors.vendorName && <p className="text-xs text-red-500">{errors.vendorName.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vp-vendor-phone">Phone</Label>
                  <Input
                    id="vp-vendor-phone"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder="10-digit mobile number"
                    {...filtered('vendorPhone', digitsOnly(LIMITS.phone))}
                  />
                  {errors.vendorPhone && <p className="text-xs text-red-500">{errors.vendorPhone.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vp-vendor-email">Email</Label>
                  <Input id="vp-vendor-email" type="email" maxLength={LIMITS.email} {...register('vendorEmail')} />
                  {errors.vendorEmail && <p className="text-xs text-red-500">{errors.vendorEmail.message}</p>}
                </div>
                <div className="space-y-2 sm:col-span-3">
                  <Label htmlFor="vp-vendor-address">Address</Label>
                  <Textarea
                    id="vp-vendor-address"
                    rows={2}
                    maxLength={LIMITS.address}
                    placeholder="Street, area, city, PIN code"
                    {...register('vendorAddress')}
                  />
                  {errors.vendorAddress && <p className="text-xs text-red-500">{errors.vendorAddress.message}</p>}
                </div>
              </div>
            )}
          </section>

          {/* Expense */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-gray-900">Expense</h4>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="vp-date">
                  Date of expense <span className="text-red-500">*</span>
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
                {errors.expenseDate && <p className="text-xs text-red-500">{errors.expenseDate.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="vp-bill">Bill number</Label>
                <Input id="vp-bill" maxLength={LIMITS.billNumber} {...register('billNumber')} />
                {errors.billNumber && <p className="text-xs text-red-500">{errors.billNumber.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="vp-resident">Resident (optional)</Label>
                <Controller
                  control={control}
                  name="residentId"
                  render={({ field }) => (
                    <Select
                      value={field.value || 'NONE'}
                      onValueChange={(v) => field.onChange(!v || v === 'NONE' ? '' : v)}
                      disabled={!!record?.invoiced}
                    >
                      <SelectTrigger id="vp-resident" className="w-full">
                        <SelectValue placeholder="None" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">None</SelectItem>
                        {residents.map((resident) => (
                          <SelectItem key={resident.id} value={resident.id}>
                            {resident.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="vp-particulars">
                Particulars <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="vp-particulars"
                rows={2}
                placeholder="What was this expense for?"
                maxLength={LIMITS.particulars}
                {...register('particulars')}
              />
              {errors.particulars && <p className="text-xs text-red-500">{errors.particulars.message}</p>}
            </div>
            <CategorySplitPicker
              idPrefix="vp"
              categories={categories}
              value={category}
              onChange={(next) => {
                setCategory(next)
                setCategoryError(undefined)
              }}
              amount={newMoney || payable}
              legacyCategory={record?.categoryId ? { id: record.categoryId, name: record.categoryName } : null}
              error={categoryError}
            />
            {isEdit && !record.categoryId && (
              <p className="text-xs text-gray-500">Currently: {record.categoryName}. Pick a category to change it.</p>
            )}
            {residentId && (
              <div className="space-y-2 sm:max-w-xs">
                <Label htmlFor="vp-resident-charge">Charge to resident (₹)</Label>
                <Input
                  id="vp-resident-charge"
                  inputMode="decimal"
                  disabled={!!record?.invoiced}
                  {...filtered('residentCharge', decimalOnly(10))}
                />
                {errors.residentCharge && <p className="text-xs text-red-500">{errors.residentCharge.message}</p>}
                <p className="text-xs text-gray-500">
                  {record?.invoiced
                    ? 'Already on the resident’s invoice, so the resident and charge can no longer be changed.'
                    : 'Added to the resident’s bill on the expense date. Leave empty to bill nothing.'}
                </p>
              </div>
            )}
          </section>

          {/* Items */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-gray-900">Items</h4>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => append({ itemName: '', quantity: '1', unitPrice: '' })}
              >
                <Plus className="mr-1 h-4 w-4" />
                Add item
              </Button>
            </div>
            <div className="space-y-2">
              {fields.map((field, index) => {
                const qty = Number(lineItems[index]?.quantity) || 0
                const price = Number(lineItems[index]?.unitPrice) || 0
                return (
                  <div key={field.id} className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-12 space-y-1 sm:col-span-5">
                      {index === 0 && (
                        <Label className="text-xs">
                          Item <span className="text-red-500">*</span>
                        </Label>
                      )}
                      <Input
                        aria-label={`Item ${index + 1} name`}
                        placeholder="Item or service"
                        maxLength={LIMITS.itemName}
                        aria-invalid={!!errors.lineItems?.[index]?.itemName}
                        {...register(`lineItems.${index}.itemName`)}
                      />
                    </div>
                    <div className="col-span-4 space-y-1 sm:col-span-2">
                      {index === 0 && (
                        <Label className="text-xs">
                          Qty <span className="text-red-500">*</span>
                        </Label>
                      )}
                      <Input
                        aria-label={`Item ${index + 1} quantity`}
                        inputMode="decimal"
                        aria-invalid={!!errors.lineItems?.[index]?.quantity}
                        {...filtered(`lineItems.${index}.quantity`, decimalOnly(6))}
                      />
                    </div>
                    <div className="col-span-4 space-y-1 sm:col-span-2">
                      {index === 0 && (
                        <Label className="text-xs">
                          Unit price (₹) <span className="text-red-500">*</span>
                        </Label>
                      )}
                      <Input
                        aria-label={`Item ${index + 1} unit price`}
                        inputMode="decimal"
                        aria-invalid={!!errors.lineItems?.[index]?.unitPrice}
                        {...filtered(`lineItems.${index}.unitPrice`, decimalOnly(8))}
                      />
                    </div>
                    <div className="col-span-3 pb-2 text-right text-sm font-medium text-gray-700 sm:col-span-2">
                      {formatCurrencyINR(qty * price)}
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove item ${index + 1}`}
                        disabled={fields.length === 1}
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    {errors.lineItems?.[index] && (
                      <p className="col-span-12 text-xs text-red-500">
                        {[
                          errors.lineItems[index]?.itemName?.message,
                          errors.lineItems[index]?.quantity?.message,
                          errors.lineItems[index]?.unitPrice?.message,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
            {(errors.lineItems?.message || errors.lineItems?.root?.message) && (
              <p className="text-xs text-red-500">{errors.lineItems.message ?? errors.lineItems.root?.message}</p>
            )}
            <div className="flex justify-end text-sm">
              <span className="text-gray-600">Total payable:&nbsp;</span>
              <span className="font-semibold text-gray-900">{formatCurrencyINR(payable)}</span>
            </div>
          </section>

          {/* Payment */}
          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-gray-900">Payment</h4>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="vp-status">Status</Label>
                <Controller
                  control={control}
                  name="paymentStatus"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                      <SelectTrigger id="vp-status" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {VENDOR_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {VENDOR_STATUS_LABELS[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              {(status === 'PARTIALLY_PAID' || status === 'UNDER_VERIFICATION') && (
                <div className="space-y-2">
                  <Label htmlFor="vp-paid">
                    Total paid so far (₹) {status === 'PARTIALLY_PAID' && <span className="text-red-500">*</span>}
                  </Label>
                  <Input id="vp-paid" inputMode="decimal" {...filtered('paidAmount', decimalOnly(10))} />
                  {(errors.paidAmount || overpaid) && (
                    <p className="text-xs text-red-500">
                      {overpaid
                        ? `Paid amount cannot exceed the total payable (${formatCurrencyINR(payable)})`
                        : errors.paidAmount?.message}
                    </p>
                  )}
                  {!errors.paidAmount && !overpaid && paid > 0 && paid < payable && (
                    <p className="text-xs text-gray-600">
                      Remaining balance:{' '}
                      <span className="font-semibold text-amber-700">{formatCurrencyINR(money(payable - paid))}</span>
                    </p>
                  )}
                </div>
              )}
              {status === 'PAID' && (
                <div className="space-y-2">
                  <Label>Amount paid</Label>
                  <p className="flex h-9 items-center text-sm font-semibold text-emerald-700">
                    {formatCurrencyINR(payable)}
                  </p>
                </div>
              )}
            </div>

            {!isEdit && !category.splitEnabled && paid > 0 && (
              <BudgetHint
                departmentId={categories.find((c) => c.id === category.categoryId)?.departmentId}
                departmentName={categories.find((c) => c.id === category.categoryId)?.department?.name}
                amount={paid}
              />
            )}

            {showPaymentFields && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="vp-funding">Paid from</Label>
                    <Controller
                      control={control}
                      name="fundingSource"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                          <SelectTrigger id="vp-funding" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.keys(FUNDING_SOURCE_LABELS) as VendorFundingSource[]).map((s) => (
                              <SelectItem key={s} value={s}>
                                {FUNDING_SOURCE_LABELS[s]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="vp-mode">Payment mode</Label>
                    <Controller
                      control={control}
                      name="paymentMode"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                          <SelectTrigger id="vp-mode" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {VENDOR_FORM_PAYMENT_MODES.map((m) => (
                              <SelectItem key={m} value={m}>
                                {VENDOR_PAYMENT_MODE_LABELS[m]}
                              </SelectItem>
                            ))}
                            {record?.paymentMode &&
                              !(VENDOR_FORM_PAYMENT_MODES as readonly string[]).includes(record.paymentMode) &&
                              record.paymentMode !== 'PETTY_CASH' && (
                                <SelectItem value={record.paymentMode}>
                                  {VENDOR_PAYMENT_MODE_LABELS[record.paymentMode] ?? record.paymentMode}
                                </SelectItem>
                              )}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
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
                          placeholder="Today"
                          className="w-full"
                        />
                      )}
                    />
                    {errors.paymentDate && <p className="text-xs text-red-500">{errors.paymentDate.message}</p>}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="vp-bank">Bank</Label>
                    <Input id="vp-bank" maxLength={LIMITS.bank} {...register('bankName')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="vp-reference">Reference / transaction no.</Label>
                    <Input id="vp-reference" maxLength={LIMITS.reference} {...register('referenceNumber')} />
                  </div>
                </div>
                {isEdit && newMoney > 0 && (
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
                {fromPettyCash && (
                  <p className="rounded-md bg-sky-50 px-3 py-2 text-xs text-sky-800">
                    {drawsBalance
                      ? `${formatCurrencyINR(newMoney)} will be deducted from the petty cash balance of the chosen ${
                          category.splitEnabled ? 'categories' : 'category'
                        }.`
                      : `${formatCurrencyINR(newMoney)} will be recorded in the petty cash log, but ${
                          VENDOR_PAYMENT_MODE_LABELS[paymentMode] ?? paymentMode
                        } does not reduce the petty cash balance.`}
                  </p>
                )}
              </>
            )}
          </section>

          {/* Notes, acknowledgement, documents */}
          <section className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="vp-remarks">Remarks</Label>
                <Textarea id="vp-remarks" rows={2} maxLength={LIMITS.remarks} {...register('remarks')} />
                {errors.remarks && <p className="text-xs text-red-500">{errors.remarks.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="vp-ack">Payment acknowledgement</Label>
                <Controller
                  control={control}
                  name="acknowledgementChannel"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                      <SelectTrigger id="vp-ack" className="w-full">
                        <SelectValue />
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
            </div>

            <div className="space-y-2">
              <Label>Documents</Label>
              <div className="space-y-1.5">
                {existingDocs.map((doc) => (
                  <div key={doc.id} className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm">
                    <FileText className="h-4 w-4 shrink-0 text-gray-500" />
                    <a
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-w-0 flex-1 truncate text-[#005390] hover:underline"
                    >
                      {doc.documentName}
                    </a>
                    <span className="text-xs text-gray-500">{DOCUMENT_TYPE_LABELS[doc.documentType]}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${doc.documentName}`}
                      onClick={() => setRemovedDocIds((ids) => [...ids, doc.id])}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {newDocs.map((doc, index) => (
                  <div
                    key={`${doc.file.name}-${index}`}
                    className="flex items-center gap-2 rounded-md border px-3 py-1.5"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-gray-500" />
                    <span className="min-w-0 flex-1 truncate text-sm">{doc.file.name}</span>
                    <Select
                      value={doc.documentType}
                      onValueChange={(v) =>
                        v &&
                        setNewDocs((docs) =>
                          docs.map((d, i) => (i === index ? { ...d, documentType: v as VendorDocumentType } : d)),
                        )
                      }
                    >
                      <SelectTrigger className="h-8 w-28" aria-label={`Type of ${doc.file.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(DOCUMENT_TYPE_LABELS) as VendorDocumentType[]).map((t) => (
                          <SelectItem key={t} value={t}>
                            {DOCUMENT_TYPE_LABELS[t]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <button
                      type="button"
                      aria-label={`Remove ${doc.file.name}`}
                      onClick={() => setNewDocs((docs) => docs.filter((_, i) => i !== index))}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Paperclip className="mr-1.5 h-4 w-4" />
                Attach documents
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPTED_DOCUMENT_TYPES.join(',')}
                className="hidden"
                onChange={(e) => pickDocuments(e.target.files)}
              />
              <p className="text-xs text-gray-500">
                PDF, image, Word or Excel; up to 20 MB each, {MAX_DOCUMENTS} at most.
              </p>
              {docError && <p className="text-xs text-red-500">{docError}</p>}
            </div>
          </section>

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
              {isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Expense'}
            </SaveButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default VendorExpenseModal
