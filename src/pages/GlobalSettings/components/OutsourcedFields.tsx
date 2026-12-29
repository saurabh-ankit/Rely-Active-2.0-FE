import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { needsCommissionReason, outsourcedErrors, type OutsourcedDraft } from './outsourcedForm'

const COMMISSION_OPTIONS = {
  RULE: "Property's billing rule",
  PERCENTAGE: 'Own percentage',
  FIXED: 'Own fixed amount',
} as const

interface OutsourcedFieldsProps {
  idPrefix: string
  value: OutsourcedDraft
  onChange: (next: OutsourcedDraft) => void
  /** After a failed save. */
  showErrors: boolean
}

/** In-house or Outsourced, for an R&M or Concierge role; an outsourced one has vendor details. */
export function OutsourcedFields({ idPrefix, value, onChange, showErrors }: OutsourcedFieldsProps) {
  const errors = showErrors ? outsourcedErrors(value) : {}
  const set = (patch: Partial<OutsourcedDraft>) => onChange({ ...value, ...patch })
  const input = (
    field:
      | 'agencyName'
      | 'gstNumber'
      | 'upiId'
      | 'bankAccountName'
      | 'bankAccountNumber'
      | 'bankIfsc'
      | 'commissionValue'
      | 'commissionReason',
    label: string,
    maxLength: number,
    extra: { helperText?: string; required?: boolean; inputMode?: 'numeric' | 'decimal'; upper?: boolean } = {},
  ) => {
    const { upper, ...props } = extra
    return (
      <Input
        id={`${idPrefix}-${field}`}
        label={label}
        value={value[field]}
        onChange={(e) => set({ [field]: upper ? e.target.value.toUpperCase() : e.target.value })}
        maxLength={maxLength}
        autoComplete="off"
        {...props}
        {...(errors[field] ? { error: errors[field] } : {})}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <p id={`${idPrefix}-employment`} className="mb-1.5 text-xs font-semibold text-gray-700">
          Employment type
        </p>
        <RadioGroup
          aria-labelledby={`${idPrefix}-employment`}
          value={value.isOutsourced ? 'OUTSOURCED' : 'IN_HOUSE'}
          onValueChange={(next) => set({ isOutsourced: next === 'OUTSOURCED' })}
          className="flex flex-wrap gap-6"
        >
          {(['IN_HOUSE', 'OUTSOURCED'] as const).map((type) => (
            <Label key={type} className="flex items-center gap-2 text-xs font-medium text-gray-800">
              <RadioGroupItem value={type} />
              {type === 'IN_HOUSE' ? 'In-house' : 'Outsourced'}
            </Label>
          ))}
        </RadioGroup>
        {value.isOutsourced && (
          <p className="mt-1.5 text-[11px] font-medium text-gray-500">
            Paid per ticket. Tickets are not offered to them automatically; an admin assigns them.
          </p>
        )}
      </div>

      {value.isOutsourced && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {input('agencyName', 'Agency name', 150, {
            helperText: 'For grouping only. Each person is paid individually.',
          })}
          {input('gstNumber', 'GST number', 15, { upper: true })}
          {input('upiId', 'UPI ID', 95)}
          {input('bankAccountName', 'Account holder name', 150)}
          {input('bankAccountNumber', 'Bank account number', 18, { inputMode: 'numeric' })}
          {input('bankIfsc', 'IFSC code', 11, { upper: true })}
          <div>
            <Label htmlFor={`${idPrefix}-commissionType`} className="mb-1.5 block text-xs font-semibold text-gray-700">
              Commission
            </Label>
            <Select
              value={value.commissionType}
              onValueChange={(next) =>
                set({ commissionType: next as OutsourcedDraft['commissionType'], commissionValue: '' })
              }
              items={COMMISSION_OPTIONS}
            >
              <SelectTrigger
                id={`${idPrefix}-commissionType`}
                className="h-auto w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-xs font-medium text-gray-900 shadow-2xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(COMMISSION_OPTIONS).map(([key, label]) => (
                  <SelectItem key={key} value={key} label={label}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {value.commissionType !== 'RULE' &&
            input('commissionValue', value.commissionType === 'PERCENTAGE' ? 'Commission (%)' : 'Commission (₹)', 10, {
              required: true,
              inputMode: 'decimal',
            })}
          {needsCommissionReason(value) &&
            input('commissionReason', 'Reason for changing the commission', 500, { required: true })}
        </div>
      )}
    </div>
  )
}
