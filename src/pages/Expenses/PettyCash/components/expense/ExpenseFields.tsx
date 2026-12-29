import { type ReactNode, useRef, useState } from 'react'
import { ChevronDown, Plus, Trash2, FileText, Paperclip, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useFieldArray, useFormContext, useWatch, Controller } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { formatCurrencyINR } from '../../constants'
import { LIMITS, decimalOnly, digitsOnly } from '../vendor/inputFilters'
import { filteredField, payableOf, type ExpenseFormValues } from './expenseForm'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type {
  VendorPayment,
  VendorDocumentType,
  VendorDocumentUpload,
  VendorPaymentDocument,
} from '@/lib/types/vendorPayment'
import { ACCEPTED_DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS, MAX_DOCUMENTS, MAX_DOCUMENT_BYTES } from '../../vendorConstants'

export const FieldError = ({ message }: { message?: string | undefined }) =>
  message ? <p className="text-xs text-red-500">{message}</p> : null

interface FormSectionProps {
  title: string
  /** Shown beside the title while the section is closed. */
  hint?: string
  open: boolean
  /** Left out when the section has to stay open. */
  onToggle?: (() => void) | undefined
  children: ReactNode
}

/** A part of the form most expenses do not need: closed until it is asked for. */
export const FormSection = ({ title, hint, open, onToggle, children }: FormSectionProps) => (
  <section className="rounded-xl border border-slate-200">
    <button
      type="button"
      aria-expanded={open}
      disabled={!onToggle}
      onClick={onToggle}
      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
    >
      <span className="min-w-0 text-sm font-semibold text-slate-800">
        {title}
        {!open && hint && <span className="ml-2 font-normal text-slate-500">{hint}</span>}
      </span>
      {onToggle && (
        <ChevronDown
          aria-hidden
          className={cn('h-4 w-4 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')}
        />
      )}
    </button>
    {open && <div className="space-y-3 border-t border-slate-100 p-3">{children}</div>}
  </section>
)

interface ChoiceButtonsProps<T extends string> {
  options: ReadonlyArray<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
}

/** A short choice shown as buttons, all options in view. */
export const ChoiceButtons = <T extends string>({ options, value: chosen, onChange }: ChoiceButtonsProps<T>) => (
  <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    {options.map(({ value, label }) => (
      <Button
        key={value}
        type="button"
        variant="outline"
        aria-pressed={chosen === value}
        onClick={() => onChange(value)}
        className={chosen === value ? 'border-[#2a517c] bg-[#2a517c]/5 text-[#2a517c]' : ''}
      >
        {label}
      </Button>
    ))}
  </div>
)

/** The bill item by item, in place of one amount. */
export const ItemFields = () => {
  const form = useFormContext<ExpenseFormValues>()
  const {
    register,
    control,
    formState: { errors },
  } = form
  const { fields, append, remove } = useFieldArray({ control, name: 'lineItems' })
  const lineItems = useWatch({ control, name: 'lineItems' })

  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-12 gap-2 text-xs font-medium text-gray-600 sm:grid" aria-hidden>
        <span className="col-span-5">Item</span>
        <span className="col-span-2">Qty</span>
        <span className="col-span-2">Unit price (₹)</span>
      </div>
      {fields.map((field, index) => {
        const problems = errors.lineItems?.[index]
        return (
          <div key={field.id} className="grid grid-cols-12 items-center gap-2">
            <Input
              className="col-span-12 sm:col-span-5"
              aria-label={`Item ${index + 1} name`}
              placeholder="Item or service"
              maxLength={LIMITS.itemName}
              aria-invalid={!!problems?.itemName}
              {...register(`lineItems.${index}.itemName`)}
            />
            <Input
              className="col-span-3 sm:col-span-2"
              aria-label={`Item ${index + 1} quantity`}
              placeholder="Qty"
              inputMode="decimal"
              aria-invalid={!!problems?.quantity}
              {...filteredField(form, `lineItems.${index}.quantity`, decimalOnly(6))}
            />
            <Input
              className="col-span-4 sm:col-span-2"
              aria-label={`Item ${index + 1} unit price`}
              placeholder="Price"
              inputMode="decimal"
              aria-invalid={!!problems?.unitPrice}
              {...filteredField(form, `lineItems.${index}.unitPrice`, decimalOnly(8))}
            />
            <span className="col-span-4 text-right text-sm font-medium text-gray-700 sm:col-span-2">
              {formatCurrencyINR(
                (Number(lineItems[index]?.quantity) || 0) * (Number(lineItems[index]?.unitPrice) || 0),
              )}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="col-span-1"
              aria-label={`Remove item ${index + 1}`}
              disabled={fields.length === 1}
              onClick={() => remove(index)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            {problems && (
              <p className="col-span-12 text-xs text-red-500">
                {[problems.itemName?.message, problems.quantity?.message, problems.unitPrice?.message]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        )
      })}
      <FieldError message={errors.lineItems?.message ?? errors.lineItems?.root?.message} />
      <div className="flex items-center justify-between text-sm">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => append({ itemName: '', quantity: '1', unitPrice: '' })}
        >
          <Plus className="mr-1 h-4 w-4" />
          Add item
        </Button>
        <span className="text-gray-600">
          Total:{' '}
          <span className="font-semibold text-gray-900">
            {formatCurrencyINR(payableOf({ itemised: true, amount: '', lineItems }))}
          </span>
        </span>
      </div>
    </div>
  )
}

interface VendorFieldsProps {
  vendors: Array<{ id: string; name: string }>
  record?: VendorPayment | null | undefined
  /** Someone is still owed money. */
  required: boolean
}

/** Who was paid, or is owed: a registered vendor, or a name typed in. */
export const VendorFields = ({ vendors, record, required }: VendorFieldsProps) => {
  const form = useFormContext<ExpenseFormValues>()
  const {
    register,
    control,
    setValue,
    formState: { errors },
  } = form
  const vendorMode = useWatch({ control, name: 'vendorMode' })
  const star = required && <span className="text-red-500">*</span>

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {(['DIRECT', 'REGISTERED'] as const).map((mode) => (
          <Button
            key={mode}
            type="button"
            variant="outline"
            aria-pressed={vendorMode === mode}
            onClick={() => setValue('vendorMode', mode)}
            className={vendorMode === mode ? 'border-[#2a517c] bg-[#2a517c]/5 text-[#2a517c]' : ''}
          >
            {mode === 'REGISTERED' ? 'Registered vendor' : 'Someone else'}
          </Button>
        ))}
      </div>
      {vendorMode === 'REGISTERED' ? (
        <div className="space-y-2">
          <Label htmlFor="vp-supplier">Vendor {star}</Label>
          <Controller
            control={control}
            name="supplierId"
            render={({ field }) => (
              <Select value={field.value} onValueChange={(v) => field.onChange(v ?? '')}>
                <SelectTrigger id="vp-supplier" className="w-full">
                  <SelectValue placeholder="Select a vendor">
                    {vendors.find((v) => v.id === field.value)?.name ??
                      (field.value ? record?.vendorName : 'Select a vendor')}
                  </SelectValue>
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
              No vendors are linked to this property yet. Choose “Someone else” instead.
            </p>
          )}
          <FieldError message={errors.supplierId?.message} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="vp-vendor-name">Vendor name {star}</Label>
            <Input
              id="vp-vendor-name"
              placeholder="Shop or person"
              maxLength={LIMITS.name}
              {...register('vendorName')}
            />
            <FieldError message={errors.vendorName?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vp-vendor-phone">Phone</Label>
            <Input
              id="vp-vendor-phone"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="10-digit mobile number"
              {...filteredField(form, 'vendorPhone', digitsOnly(LIMITS.phone))}
            />
            <FieldError message={errors.vendorPhone?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vp-vendor-email">Email</Label>
            <Input id="vp-vendor-email" type="email" maxLength={LIMITS.email} {...register('vendorEmail')} />
            <FieldError message={errors.vendorEmail?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vp-vendor-address">Address</Label>
            <Input id="vp-vendor-address" maxLength={LIMITS.address} {...register('vendorAddress')} />
            <FieldError message={errors.vendorAddress?.message} />
          </div>
        </div>
      )}
    </>
  )
}

interface DocumentsFieldProps {
  /** Already on the expense, less the ones being removed. */
  existing: VendorPaymentDocument[]
  onRemoveExisting: (id: string) => void
  added: VendorDocumentUpload[]
  onChange: (docs: VendorDocumentUpload[]) => void
}

/** The bill or receipt, and any other papers. */
export const DocumentsField = ({ existing, onRemoveExisting, added, onChange }: DocumentsFieldProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [error, setError] = useState<string>()

  const pick = (files: FileList | null) => {
    // Copy the files first: clearing the input (so the same file can be picked again) empties its FileList.
    const picked = files ? Array.from(files) : []
    if (inputRef.current) inputRef.current.value = ''
    if (!picked.length) return
    const wrongType = picked.find((f) => !ACCEPTED_DOCUMENT_TYPES.includes(f.type))
    if (wrongType) return setError(`"${wrongType.name}" is not a supported file (PDF, image, Word or Excel)`)
    const tooLarge = picked.find((f) => f.size > MAX_DOCUMENT_BYTES)
    if (tooLarge) return setError(`"${tooLarge.name}" is larger than 20 MB`)
    if (added.length + existing.length + picked.length > MAX_DOCUMENTS)
      return setError(`At most ${MAX_DOCUMENTS} documents per expense`)
    setError(undefined)
    onChange([
      ...added,
      ...picked.map((file) => ({ file, documentType: 'BILL' as VendorDocumentType, documentName: file.name })),
    ])
  }

  return (
    <div className="space-y-2">
      {existing.map((doc) => (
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
          <button type="button" aria-label={`Remove ${doc.documentName}`} onClick={() => onRemoveExisting(doc.id)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      {added.map((doc, index) => (
        <div key={`${doc.file.name}-${index}`} className="flex items-center gap-2 rounded-md border px-3 py-1.5">
          <FileText className="h-4 w-4 shrink-0 text-gray-500" />
          <span className="min-w-0 flex-1 truncate text-sm">{doc.file.name}</span>
          <Select
            value={doc.documentType}
            onValueChange={(v) =>
              v && onChange(added.map((d, i) => (i === index ? { ...d, documentType: v as VendorDocumentType } : d)))
            }
          >
            <SelectTrigger className="h-8 w-28" aria-label={`Type of ${doc.file.name}`}>
              <SelectValue>{DOCUMENT_TYPE_LABELS[doc.documentType]}</SelectValue>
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
            onClick={() => onChange(added.filter((_, i) => i !== index))}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
          <Paperclip className="mr-1.5 h-4 w-4" />
          Attach bill or receipt
        </Button>
        <span className="text-xs text-gray-500">PDF, image, Word or Excel, up to 20 MB each</span>
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        aria-label="Bill or receipt files"
        accept={ACCEPTED_DOCUMENT_TYPES.join(',')}
        className="hidden"
        onChange={(e) => pick(e.target.files)}
      />
      <FieldError message={error} />
    </div>
  )
}
