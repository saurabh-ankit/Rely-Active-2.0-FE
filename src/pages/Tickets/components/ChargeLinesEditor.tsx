import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type {
  TicketBillingInfo,
  TicketChargeType,
  ServicePayer,
  TicketCharge,
  TicketCharging,
} from '@/lib/types/serviceBilling'
import {
  CHARGE_TYPES,
  canChargeService,
  defaultPayer,
  lineTotal,
  newLine,
  ruleHint,
  rupees,
  type ChargeForm,
  type LineErrors,
  addChargeLabel,
  amountNow,
  chargeTypeLabel,
  lineOf,
  residentCanPay,
  toInput,
  validateLine,
} from '../chargeForm'
import { useState } from 'react'
import { SaveButton } from '@/components/common/SaveButton'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import {
  addTicketChargeAPI,
  adjustTicketChargeAPI,
  editTicketChargeAPI,
  waiveTicketChargeAPI,
} from '@/lib/services/serviceBillingService'
import { notifyError, notifySuccess } from '@/utils/toast'

const ErrorText = ({ id, text }: { id: string; text?: string }) =>
  text ? (
    <p id={id} className="mt-1 text-xs text-red-600">
      {text}
    </p>
  ) : null

interface FieldsProps {
  line: ChargeForm
  billing: TicketBillingInfo
  errors?: LineErrors
  onChange: (line: ChargeForm) => void
}

/** The fields of one charge: type, what for, quantity and price. */
export function ChargeFields({ line, billing, errors = {}, onChange }: FieldsProps) {
  const id = (name: string) => `charge-${line.key}-${name}`
  const field = (name: 'description' | 'quantity' | 'unitPrice') => ({
    id: id(name),
    value: line[name],
    'aria-invalid': !!errors[name],
    'aria-describedby': errors[name] ? id(`${name}-error`) : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...line, [name]: e.target.value }),
    className: 'text-sm',
  })
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[11rem_1fr]">
        <div>
          <Label htmlFor={id('type')} className="mb-1 block text-xs font-semibold text-gray-700">
            Type
          </Label>
          <NativeSelect
            id={id('type')}
            value={line.chargeType}
            disabled={line.isFixed}
            onChange={(e) => onChange({ ...line, chargeType: e.target.value as TicketChargeType })}
            className="w-full"
          >
            {CHARGE_TYPES.map(([value, label]) => (
              <NativeSelectOption
                key={value}
                value={value}
                disabled={value === 'SERVICE' && line.chargeType !== 'SERVICE' && !canChargeService(billing)}
              >
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor={id('description')} className="mb-1 block text-xs font-semibold text-gray-700">
            What for
          </Label>
          <Input
            {...field('description')}
            maxLength={255}
            placeholder={line.chargeType === 'SERVICE' ? 'e.g. Tap repair' : 'e.g. Washer 15 mm'}
          />
          <ErrorText id={id('description-error')} text={errors.description} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor={id('quantity')} className="mb-1 block text-xs font-semibold text-gray-700">
            Quantity
          </Label>
          <Input {...field('quantity')} inputMode="decimal" />
          <ErrorText id={id('quantity-error')} text={errors.quantity} />
        </div>
        <div>
          <Label htmlFor={id('unitPrice')} className="mb-1 block text-xs font-semibold text-gray-700">
            Price each (₹)
          </Label>
          <Input {...field('unitPrice')} inputMode="decimal" placeholder="0.00" />
          <ErrorText id={id('unitPrice-error')} text={errors.unitPrice} />
        </div>
        <div className="col-span-2 text-sm sm:col-span-1">
          <p className="mb-1 text-xs font-semibold text-gray-700">Amount</p>
          <p className="py-1.5 font-semibold tabular-nums text-gray-900">{rupees(lineTotal(line))}</p>
        </div>
      </div>
      {billing.outsourced && line.chargeType !== 'SERVICE' && (
        <Label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
          <Checkbox
            checked={line.suppliedByVendor}
            onCheckedChange={(checked) => onChange({ ...line, suppliedByVendor: checked === true })}
          />
          Supplied by the outsourced person
        </Label>
      )}
    </div>
  )
}

interface Props {
  lines: ChargeForm[]
  billing: TicketBillingInfo
  /** Errors by line key, once the form was submitted. */
  errors: Record<string, LineErrors>
  onChange: (lines: ChargeForm[]) => void
}

/** The service and material charges of a ticket, entered while completing it. */
export function ChargeLinesEditor({ lines, billing, errors, onChange }: Props) {
  const total = lines
    .filter((line) => defaultPayer(billing, line.chargeType) === 'RESIDENT')
    .reduce((sum, line) => sum + lineTotal(line), 0)
  const hint = ruleHint(billing)
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-bold text-gray-700">Charges</legend>
      {hint && <p className="mb-2 text-xs text-gray-600">{hint}</p>}
      <div className="space-y-3">
        {lines.map((line, index) => (
          <div key={line.key} className="rounded-xl border border-gray-200 p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-500">Charge {index + 1}</p>
              {!line.isFixed && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove charge ${index + 1}`}
                  onClick={() => onChange(lines.filter((l) => l.key !== line.key))}
                >
                  <Trash2 className="size-4 text-gray-500" />
                </Button>
              )}
            </div>
            <ChargeFields
              line={line}
              billing={billing}
              errors={errors[line.key]}
              onChange={(next) => onChange(lines.map((l) => (l.key === line.key ? next : l)))}
            />
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          {canChargeService(billing) && (
            <Button type="button" variant="outline" size="sm" onClick={() => onChange([...lines, newLine('SERVICE')])}>
              <Plus className="size-4" /> Service charge
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => onChange([...lines, newLine('CONSUMABLE')])}>
            <Plus className="size-4" /> Material
          </Button>
          <p className="ml-auto text-sm text-gray-700">
            Resident pays <span className="font-semibold tabular-nums">{rupees(total)}</span>
            {total > 0 && <span className="text-xs text-gray-500"> before GST</span>}
          </p>
        </div>
      </div>
    </fieldset>
  )
}

/** What the dialog does: add a charge, edit one, waive one, or correct one that is already invoiced. */
export type ChargeAction = { type: 'add' } | { type: 'edit' | 'waive' | 'correct'; charge: TicketCharge }

const TEXT = {
  add: { title: 'Add charge', save: 'Add charge', done: 'Charge added' },
  edit: { title: 'Edit charge', save: 'Save', done: 'Charge updated' },
  waive: { title: 'Waive charge', save: 'Waive charge', done: 'Charge waived' },
  correct: { title: 'Correct charge', save: 'Save correction', done: 'Correction added to the next bill' },
} as const

interface ChargeDialogProps {
  action: ChargeAction
  ticketId: string
  locationId: string | null
  billing: TicketBillingInfo
  charges: TicketCharge[]
  onClose: () => void
  onChanged: (charging: TicketCharging) => void
}

const AMOUNT = /^\d{1,8}(\.\d{1,2})?$/

/** Mount it only while open: it starts from the charge as it is then. */
export function ChargeDialog({
  action,
  ticketId,
  locationId,
  billing,
  charges,
  onClose,
  onChanged,
}: ChargeDialogProps) {
  const charge = action.type === 'add' ? null : action.charge
  const [line, setLine] = useState(() =>
    charge
      ? lineOf(charge)
      : newLine(
          canChargeService(billing) && !charges.some((c) => c.chargeType === 'SERVICE') ? 'SERVICE' : 'CONSUMABLE',
        ),
  )
  /** null: whatever the rule says for the chosen type. */
  const [chosenPayer, setChosenPayer] = useState<ServicePayer | null>(charge?.payer ?? null)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)

  const isLine = action.type === 'add' || action.type === 'edit'
  const residentAllowed = residentCanPay(billing, line.chargeType)
  const payer = residentAllowed ? (chosenPayer ?? defaultPayer(billing, line.chargeType)) : 'CLIENT'
  const current = charge ? amountNow(charge, charges) : 0

  const lineErrors = isLine ? validateLine(line) : {}
  const amountError =
    action.type !== 'correct'
      ? null
      : !AMOUNT.test(amount.trim())
        ? 'Enter the correct amount'
        : Number(amount) === current
          ? 'That is already the amount'
          : null
  const reasonError = !isLine && reason.trim().length < 3 ? 'Enter a reason' : null
  const valid = Object.keys(lineErrors).length === 0 && !amountError && !reasonError

  const send = () => {
    if (action.type === 'add') return addTicketChargeAPI(locationId, ticketId, toInput(line, billing, payer))
    const { id } = action.charge
    if (action.type === 'edit') return editTicketChargeAPI(locationId, ticketId, id, toInput(line, billing, payer))
    if (action.type === 'waive') return waiveTicketChargeAPI(locationId, ticketId, id, reason.trim())
    return adjustTicketChargeAPI(locationId, ticketId, id, { amount: Number(amount), reason: reason.trim() })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (!valid || saving) return
    setSaving(true)
    try {
      onChanged(await send())
      notifySuccess(TEXT[action.type].done)
      onClose()
    } catch (err) {
      notifyError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Could not save the charge',
      )
      setSaving(false)
    }
  }

  const summary = charge && `${chargeTypeLabel(charge.chargeType)}: ${charge.description}, ${rupees(current)}`
  const hint = ruleHint(billing)

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{action.type === 'add' ? addChargeLabel(charges) : TEXT[action.type].title}</DialogTitle>
          <DialogDescription>
            {action.type === 'waive'
              ? `The resident will not be billed for it. ${summary}`
              : action.type === 'correct'
                ? `It is already on an invoice, so the difference goes on the next bill. ${summary}`
                : hint || 'Service and materials are billed as separate lines.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {isLine && (
            <>
              <ChargeFields line={line} billing={billing} errors={submitted ? lineErrors : {}} onChange={setLine} />
              <div>
                <Label htmlFor="charge-payer" className="mb-1 block text-xs font-semibold text-gray-700">
                  Paid by
                </Label>
                <NativeSelect
                  id="charge-payer"
                  value={payer}
                  disabled={line.isFixed}
                  onChange={(e) => setChosenPayer(e.target.value as ServicePayer)}
                  className="w-full"
                >
                  <NativeSelectOption value="RESIDENT" disabled={!residentAllowed}>
                    Resident
                  </NativeSelectOption>
                  <NativeSelectOption value="CLIENT">Client</NativeSelectOption>
                </NativeSelect>
              </div>
            </>
          )}
          {action.type === 'correct' && (
            <div>
              <Label htmlFor="charge-correct-amount" className="mb-1 block text-xs font-semibold text-gray-700">
                Correct amount (₹)
              </Label>
              <Input
                id="charge-correct-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={submitted && !!amountError}
              />
              {submitted && amountError ? (
                <p className="mt-1 text-xs text-red-600">{amountError}</p>
              ) : (
                AMOUNT.test(amount.trim()) &&
                Number(amount) !== current && (
                  <p className="mt-1 text-xs text-gray-600">
                    The next bill gets a line of {rupees(Number(amount) - current)}.
                  </p>
                )
              )}
            </div>
          )}
          {!isLine && (
            <div>
              <Label htmlFor="charge-reason" className="mb-1 block text-xs font-semibold text-gray-700">
                Reason
              </Label>
              <Textarea
                id="charge-reason"
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                aria-invalid={submitted && !!reasonError}
              />
              {submitted && reasonError && <p className="mt-1 text-xs text-red-600">{reasonError}</p>}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <SaveButton type="submit" saving={saving}>
              {TEXT[action.type].save}
            </SaveButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
