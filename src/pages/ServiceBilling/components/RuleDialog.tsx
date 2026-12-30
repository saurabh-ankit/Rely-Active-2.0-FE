import { useState, type ReactNode } from 'react'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useSaveServiceBillingRule } from '@/hooks/react-query/serviceBilling'
import type { DepartmentOption, RuleChoices, ServiceBillingRule } from '@/lib/types/serviceBilling'
import {
  FIELD_LABELS,
  OPTIONS,
  CHARGING,
  changesCommission,
  toForm,
  toInput,
  usesVendors,
  validateRule,
  type RuleErrors,
  type RuleForm,
} from '../ruleForm'

interface RuleDialogProps {
  /** The rule being edited; null for a new one. */
  rule: ServiceBillingRule | null
  /** Starting values of a new rule. */
  initial: RuleChoices
  /** Job categories that can be chosen for a new override, or the edited rule's own. */
  jobCategories: DepartmentOption[]
  onClose: () => void
}

const Field = ({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  children: ReactNode
}) => (
  <div className="space-y-1.5">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {error ? <p className="text-xs text-red-600">{error}</p> : hint && <p className="text-xs text-gray-500">{hint}</p>}
  </div>
)

/** Adds or edits a billing rule. Mount fresh for each rule. */
export function RuleDialog({ rule, initial, jobCategories, onClose }: RuleDialogProps) {
  const [form, setForm] = useState<RuleForm>(() => toForm(rule ?? initial))
  const [jobCategoryId, setJobCategoryId] = useState<string | null>(rule?.jobCategoryId ?? null)
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<RuleErrors>({})
  const mutation = useSaveServiceBillingRule()

  const set = (changes: Partial<RuleForm>) => {
    setForm((current) => ({ ...current, ...changes }))
    setErrors({})
  }
  const vendors = usesVendors(form)
  const needsReason = changesCommission(rule, form)
  const jobCategory = jobCategories.find((c) => c.id === jobCategoryId)

  const save = () => {
    const found = validateRule(form, needsReason, reason)
    if (!jobCategoryId) found.jobCategoryId = 'Choose a job category'
    setErrors(found)
    if (Object.keys(found).length) return
    mutation.mutate(toInput(form, jobCategoryId, reason), { onSuccess: onClose })
  }

  const choice = (field: 'executionType' | 'commissionType') => {
    const options = OPTIONS[field] as readonly (readonly [string, string])[]
    return (
      <Field id={`sb-${field}`} label={FIELD_LABELS[field]}>
        <Select
          value={(form[field] as string | null) ?? ''}
          onValueChange={(value) => value && set({ [field]: value } as Partial<RuleForm>)}
        >
          <SelectTrigger id={`sb-${field}`} className="w-full">
            <SelectValue>{options.find(([key]) => key === form[field])?.[1]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {options.map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{rule ? `${jobCategory?.name ?? 'Job category'} rule` : 'Add a rule'}</DialogTitle>
          <DialogDescription>
            Replaces the property default for one job category. New tickets follow it. Tickets already raised keep the
            rule they started with.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {!rule && (
            <Field id="sb-job" label="Job category" error={errors.jobCategoryId}>
              <Select
                value={jobCategoryId ?? ''}
                onValueChange={(value) => {
                  setJobCategoryId(value || null)
                  setErrors({})
                }}
              >
                <SelectTrigger id="sb-job" className="w-full" aria-invalid={!!errors.jobCategoryId}>
                  <SelectValue placeholder="Choose a job category">
                    {jobCategory && `${jobCategory.departmentName} – ${jobCategory.name}`}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {jobCategories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.departmentName} – {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}

          <div className="space-y-2">
            <p id="sb-charging" className="text-sm font-medium">
              How is the resident charged?
            </p>
            <RadioGroup
              aria-labelledby="sb-charging"
              value={form.billingCycle}
              onValueChange={(value) => set({ billingCycle: value as RuleForm['billingCycle'] })}
              className="gap-2 sm:grid-cols-2"
            >
              {CHARGING.map((p) => (
                <Label
                  key={p.cycle}
                  className="items-start gap-2.5 rounded-xl border border-gray-200 p-3 has-data-checked:border-primary has-data-checked:bg-primary/5"
                >
                  <RadioGroupItem
                    value={p.cycle}
                    aria-labelledby={`sb-${p.cycle}`}
                    aria-describedby={`sb-${p.cycle}-hint`}
                  />
                  <span className="space-y-1">
                    <span id={`sb-${p.cycle}`} className="block text-sm leading-tight font-semibold text-gray-900">
                      {p.label}
                    </span>
                    <span id={`sb-${p.cycle}-hint`} className="block text-xs leading-snug font-normal text-gray-500">
                      {p.hint}
                    </span>
                  </span>
                </Label>
              ))}
            </RadioGroup>
          </div>

          <Field
            id="sb-service-amount"
            label="Usual service charge (₹)"
            error={errors.defaultServiceAmount}
            hint="Optional, before GST. Leave blank to enter it on each ticket."
          >
            <Input
              id="sb-service-amount"
              inputMode="decimal"
              value={form.defaultServiceAmount}
              aria-invalid={!!errors.defaultServiceAmount}
              onChange={(e) => set({ defaultServiceAmount: e.target.value })}
            />
          </Field>

          {choice('executionType')}

          {vendors && (
            <div className="space-y-4 rounded-xl border border-gray-200 p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="sb-commission">Keep a commission on outsourced work</Label>
                  <p className="text-xs text-gray-500">
                    Taken from the service charge only, before GST. A commission set on the employee is used instead.
                  </p>
                </div>
                <Switch
                  id="sb-commission"
                  checked={form.commissionEnabled}
                  onCheckedChange={(on) =>
                    set({ commissionEnabled: on, commissionType: form.commissionType ?? 'PERCENTAGE' })
                  }
                />
              </div>
              {form.commissionEnabled && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {choice('commissionType')}
                  <Field
                    id="sb-commission-value"
                    label={form.commissionType === 'FIXED' ? 'Commission (₹)' : 'Commission (%)'}
                    error={errors.commissionValue}
                  >
                    <Input
                      id="sb-commission-value"
                      inputMode="decimal"
                      value={form.commissionValue}
                      aria-invalid={!!errors.commissionValue}
                      onChange={(e) => set({ commissionValue: e.target.value })}
                    />
                  </Field>
                </div>
              )}
            </div>
          )}

          {needsReason && (
            <Field id="sb-reason" label="Reason for changing the commission" error={errors.reason}>
              <Textarea
                id="sb-reason"
                rows={2}
                maxLength={500}
                value={reason}
                aria-invalid={!!errors.reason}
                onChange={(e) => {
                  setReason(e.target.value)
                  setErrors({})
                }}
              />
            </Field>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <SaveButton type="button" saving={mutation.isPending} onClick={save}>
            Save rule
          </SaveButton>
        </div>
      </DialogContent>
    </Dialog>
  )
}
