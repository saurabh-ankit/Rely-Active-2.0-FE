import { cashOf } from '../vendorConstants'
import { useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { format } from 'date-fns'
import { FileText, Paperclip, X } from 'lucide-react'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import { useCreatePettyCashEntry, usePettyCashCategories, useUpdatePettyCashEntry } from '@/hooks/react-query/pettyCash'
import type { PettyCashEntry, PettyCashEntryInput } from '@/lib/types/pettyCash'
import { ACCEPTED_RECEIPT_TYPES, MAX_RECEIPT_BYTES, formatCurrencyINR } from '../constants'
import CategorySplitPicker from './CategorySplitPicker'
import { validateCategorySplit, type CategorySplitValue } from './categorySplit'

const todayYmd = () => format(new Date(), 'yyyy-MM-dd')

const moneySchema = z.object({
  date: z
    .string()
    .min(1, 'Date is required')
    .refine((value) => value <= todayYmd(), 'Date cannot be in the future'),
  amount: z
    .string()
    .trim()
    .min(1, 'Amount is required')
    .refine((value) => Number(value) > 0, 'Amount must be greater than 0'),
  description: z.string().trim().min(1, 'Description is required').max(1000, 'Keep it under 1000 characters'),
})
type MoneyValues = z.infer<typeof moneySchema>

interface AddMoneyModalProps {
  onClose: () => void
  /** When set, corrects this top-up (one category only); otherwise adds a new one. Mount fresh for each open. */
  entry?: PettyCashEntry | null
  /** What a new top-up starts with. */
  prefill?: { categoryId: string; amount: number; description: string }
}

/** Tops up petty cash. Spending is entered with Add Expense. */
const AddMoneyModal = ({ onClose, entry, prefill }: AddMoneyModalProps) => {
  const isEdit = !!entry
  const { data: categoriesData } = usePettyCashCategories()
  const categories = useMemo(() => (categoriesData?.data?.categories ?? []).filter((c) => c.isActive), [categoriesData])
  const createMutation = useCreatePettyCashEntry()
  const updateMutation = useUpdatePettyCashEntry()
  const isPending = createMutation.isPending || updateMutation.isPending
  const { saved, flashSaved } = useSavedFlash()

  const [category, setCategory] = useState<CategorySplitValue>({
    categoryId: entry?.categoryId ?? prefill?.categoryId ?? '',
    splitEnabled: false,
    splitCategoryIds: [],
    customPercentages: false,
    percentages: {},
  })
  const [categoryError, setCategoryError] = useState<string | undefined>()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [receipt, setReceipt] = useState<File | null>(null)
  const [receiptError, setReceiptError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<MoneyValues>({
    resolver: zodResolver(moneySchema),
    defaultValues: {
      date: entry ? entry.date.slice(0, 10) : todayYmd(),
      amount: entry ? String(Number(entry.amount)) : String(prefill?.amount ?? ''),
      description: entry?.description ?? prefill?.description ?? '',
    },
  })
  const amount = Number(useWatch({ control, name: 'amount' })) || 0
  const chosen = categories.find((c) => c.id === category.categoryId)
  const held = chosen && !category.splitEnabled ? cashOf(chosen) : null

  const pickReceipt = (file: File | undefined) => {
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (!file) return
    if (!ACCEPTED_RECEIPT_TYPES.includes(file.type))
      return setReceiptError('Receipt must be a PDF, JPEG, PNG or WebP file')
    if (file.size > MAX_RECEIPT_BYTES) return setReceiptError('Receipt must be 10 MB or smaller')
    setReceiptError(null)
    setReceipt(file)
  }

  const checkCategory = () => {
    const message = validateCategorySplit(category, true)
    setCategoryError(message)
    return !message
  }

  const submit = (v: MoneyValues) => {
    if (!checkCategory()) return
    const input: PettyCashEntryInput = {
      type: 'ADD',
      date: v.date,
      amount: Number(v.amount),
      description: v.description,
      paymentMode: 'CASH',
      receipt,
    }
    if (category.splitEnabled) {
      input.categoryIds = category.splitCategoryIds
      if (category.customPercentages) {
        input.categoryDistributions = category.splitCategoryIds.map((categoryId) => ({
          categoryId,
          percentage: Number(category.percentages[categoryId]),
        }))
      }
    } else input.categoryId = category.categoryId

    const onSuccess = () => flashSaved(onClose)
    if (isEdit) updateMutation.mutate({ id: entry.id, input }, { onSuccess })
    else createMutation.mutate(input, { onSuccess })
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !isPending && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Added Money' : 'Add Money'}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Correct this petty cash top-up.' : 'Top up petty cash. To record a spend, use Add Expense.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(submit, checkCategory)} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pc-amount">
                Amount (₹) <span className="text-red-500">*</span>
              </Label>
              <Input id="pc-amount" type="number" inputMode="decimal" min="0" step="0.01" {...register('amount')} />
              {errors.amount && <p className="text-xs text-red-500">{errors.amount.message}</p>}
            </div>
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
          </div>

          <div className="space-y-2">
            <CategorySplitPicker
              idPrefix="pc"
              categories={categories}
              value={category}
              onChange={(next) => {
                setCategory(next)
                setCategoryError(undefined)
              }}
              amount={amount}
              legacyCategory={entry?.categoryId ? { id: entry.categoryId, name: entry.category } : null}
              allowSplit={!isEdit}
              required
              error={categoryError}
            />
            {!isEdit && held && (
              <p className="text-[11px] font-medium text-slate-500">
                {held.name}: {formatCurrencyINR(held.balance)} now
                {amount > 0 && `, ${formatCurrencyINR(held.balance + amount)} after this`}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="pc-description">
              Description <span className="text-red-500">*</span>
            </Label>
            <Textarea id="pc-description" rows={2} placeholder="e.g. December top-up" {...register('description')} />
            {errors.description && <p className="text-xs text-red-500">{errors.description.message}</p>}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Paperclip className="mr-1.5 h-4 w-4" />
                {receipt || entry?.pdfUrl ? 'Replace receipt' : 'Attach receipt'}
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
                entry?.pdfUrl && (
                  <a href={entry.pdfUrl} target="_blank" rel="noreferrer" className="text-xs text-[#005390] underline">
                    View current receipt
                  </a>
                )
              )}
              <span className="text-xs text-gray-500">PDF or image, up to 10 MB</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_RECEIPT_TYPES.join(',')}
              className="hidden"
              onChange={(e) => pickReceipt(e.target.files?.[0])}
            />
            {receiptError && <p className="text-xs text-red-500">{receiptError}</p>}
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
              {isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Money'}
            </SaveButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default AddMoneyModal
