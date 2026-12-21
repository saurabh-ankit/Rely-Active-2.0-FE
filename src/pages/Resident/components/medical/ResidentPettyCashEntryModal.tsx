import { useRef, useState } from 'react'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import { useCreateResidentPettyCashEntry, useUpdateResidentPettyCashEntry } from '@/hooks/react-query/residentPettyCash'
import { cn } from '@/lib/utils'
import type { ResidentPettyCashEntry, ResidentPettyCashEntryInput } from '@/lib/types/residentPettyCash'
import { ACCEPTED_RECEIPT_TYPES, MAX_RECEIPT_BYTES } from '@/pages/Expenses/PettyCash/constants'
import { RESIDENT_PETTY_CASH_CATEGORIES } from './residentPettyCashConstants'

const todayYmd = () => format(new Date(), 'yyyy-MM-dd')

const entrySchema = z.object({
  type: z.enum(['ADD', 'DEDUCT']),
  date: z
    .string()
    .min(1, 'Date is required')
    .refine((value) => value <= todayYmd(), 'Date cannot be in the future'),
  amount: z
    .string()
    .trim()
    .min(1, 'Amount is required')
    .refine((value) => Number(value) > 0, 'Amount must be greater than 0'),
  category: z.string().trim().min(1, 'Select a category').max(100),
  description: z.string().trim().min(1, 'Description is required').max(1000, 'Keep it under 1000 characters'),
})

type EntryFormValues = z.infer<typeof entrySchema>

interface ResidentPettyCashEntryModalProps {
  residentId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When set, edits this entry; otherwise adds a new one. Mount fresh for each open. */
  entry?: ResidentPettyCashEntry | null
}

export const ResidentPettyCashEntryModal = ({
  residentId,
  open,
  onOpenChange,
  entry,
}: ResidentPettyCashEntryModalProps) => {
  const isEdit = !!entry
  const createMutation = useCreateResidentPettyCashEntry(residentId)
  const updateMutation = useUpdateResidentPettyCashEntry(residentId)
  const isPending = createMutation.isPending || updateMutation.isPending
  const { saved, flashSaved } = useSavedFlash()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [proof, setProof] = useState<File | null>(null)
  const [proofError, setProofError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<EntryFormValues>({
    resolver: zodResolver(entrySchema),
    defaultValues: {
      type: entry?.type ?? 'DEDUCT',
      date: entry ? entry.date.slice(0, 10) : todayYmd(),
      amount: entry ? String(Number(entry.amount)) : '',
      category: entry?.category ?? '',
      description: entry?.description ?? '',
    },
  })

  const type = useWatch({ control, name: 'type' })

  const pickProof = (file: File | undefined) => {
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (!file) return
    if (!ACCEPTED_RECEIPT_TYPES.includes(file.type)) {
      setProofError('Proof must be a PDF, JPEG, PNG or WebP file')
      return
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setProofError('Proof must be 10 MB or smaller')
      return
    }
    setProofError(null)
    setProof(file)
  }

  const onSubmit = (values: EntryFormValues) => {
    const input: ResidentPettyCashEntryInput = {
      date: values.date,
      amount: Number(values.amount),
      type: values.type,
      category: values.category,
      description: values.description,
      proof,
    }
    const onSuccess = () => flashSaved(() => onOpenChange(false))
    if (isEdit) updateMutation.mutate({ id: entry.id, input }, { onSuccess })
    else createMutation.mutate(input, { onSuccess })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Petty Cash Entry' : 'Add Petty Cash Entry'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update this entry of the resident’s petty cash.'
              : 'Record money added for the resident, or money spent on them.'}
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

          {type === 'ADD' && (
            <p className="rounded-md bg-sky-50 px-3 py-2 text-xs text-sky-800">
              Money added is billed to the resident&apos;s flat on its next invoice. Once it is on an invoice, this
              entry can no longer be changed or deleted.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rpc-date">
                Date <span className="text-red-500">*</span>
              </Label>
              <Controller
                control={control}
                name="date"
                render={({ field }) => (
                  <DatePicker
                    id="rpc-date"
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
              <Label htmlFor="rpc-amount">
                Amount (₹) <span className="text-red-500">*</span>
              </Label>
              <Input id="rpc-amount" type="number" inputMode="decimal" min="0" step="0.01" {...register('amount')} />
              {errors.amount && <p className="text-xs text-red-500">{errors.amount.message}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label>
              Category <span className="text-red-500">*</span>
            </Label>
            <Controller
              control={control}
              name="category"
              render={({ field }) => (
                <Select value={field.value} onValueChange={(value) => field.onChange(value ?? '')}>
                  <SelectTrigger className="w-full" aria-label="Category">
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {RESIDENT_PETTY_CASH_CATEGORIES.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                    {/* An older entry may carry a category that is not in the list. */}
                    {entry?.category && !RESIDENT_PETTY_CASH_CATEGORIES.some((name) => name === entry.category) && (
                      <SelectItem value={entry.category}>{entry.category}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.category && <p className="text-xs text-red-500">{errors.category.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="rpc-description">
              Description <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="rpc-description"
              rows={3}
              maxLength={1000}
              placeholder="What was this for?"
              {...register('description')}
            />
            {errors.description && <p className="text-xs text-red-500">{errors.description.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="rpc-proof">Proof (bill or receipt)</Label>
            <input
              ref={fileInputRef}
              id="rpc-proof"
              type="file"
              accept={ACCEPTED_RECEIPT_TYPES.join(',')}
              className="hidden"
              onChange={(e) => pickProof(e.target.files?.[0])}
            />
            {proof ? (
              <div className="flex items-center justify-between gap-2 rounded-md border bg-slate-50 px-3 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-gray-500" />
                  <span className="truncate">{proof.name}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Remove proof"
                  onClick={() => setProof(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Paperclip className="mr-1.5 h-4 w-4" />
                  {entry?.proofUrl ? 'Replace proof' : 'Attach proof'}
                </Button>
                {entry?.proofUrl && (
                  <a
                    href={entry.proofUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-[#005390] hover:underline"
                  >
                    View current proof
                  </a>
                )}
                <span className="text-xs text-gray-500">PDF, JPEG, PNG or WebP, up to 10 MB</span>
              </div>
            )}
            {proofError && <p className="text-xs text-red-500">{proofError}</p>}
          </div>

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
