import { useState } from 'react'
import { Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useDepartmentBudgetQuery, useSaveDepartmentBudgetMutation } from '@/hooks/react-query/departmentBudget'
import { useLocationStore } from '@/lib/stores/locationStore'
import type { ManagedDepartmentItem } from '@/lib/types'
import { notifyError, notifySuccess } from '@/utils/toast'
import { formatCurrencyINR } from '@/pages/Expenses/PettyCash/constants'

interface ManageBudgetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  department: ManagedDepartmentItem | null
}

const triggerClass =
  'w-full rounded-xl border border-gray-200 bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto'

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback

/** "1500" → 1500; empty or not a number → null. */
const parseAmount = (value: string): number | null => {
  const trimmed = value.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : null
}

/**
 * Manage Budget: a department's budget at one property. Money can be added any time (no period), and
 * the per-expense limit is the largest single expense that needs no approval. Spending that is more
 * than the limit, or more than what the department has available (its petty cash balance), is sent to the person's Reports to.
 */
export function ManageBudgetDialog(props: ManageBudgetDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {/* Mounted while open, so each opening starts fresh. */}
      {props.open && props.department && <ManageBudgetBody key={props.department.id} {...props} />}
    </Dialog>
  )
}

function ManageBudgetBody({ onOpenChange, department }: ManageBudgetDialogProps) {
  const dept = department!
  const selectedLocationId = useLocationStore((s) => s.selectedLocationId)
  const locations = useLocationStore((s) => s.accessibleLocations)
  const [locationId, setLocationId] = useState<string>(selectedLocationId || locations[0]?.id || '')

  const { data: budget, isLoading } = useDepartmentBudgetQuery(dept.id, locationId)
  const saveBudget = useSaveDepartmentBudgetMutation()

  // The limit being typed; null until touched, so it follows what is saved.
  const [limitDraft, setLimitDraft] = useState<string | null>(null)
  const savedLimit = budget?.expenseLimit == null ? '' : String(budget.expenseLimit)
  const limitText = limitDraft ?? savedLimit
  const [error, setError] = useState<string | null>(null)

  const available = budget?.availableAmount ?? 0
  const propertyName = locations.find((l) => l.id === locationId)?.property_name

  const saveLimit = async () => {
    const limit = parseAmount(limitText)
    if (limitText.trim() && (limit === null || limit <= 0)) {
      setError('The per-expense limit must be more than zero. Leave it empty for no limit.')
      return
    }
    try {
      // There is no on/off switch in this dialog, so saving a limit also turns the budget on.
      await saveBudget.mutateAsync({ departmentId: dept.id, locationId, expenseLimit: limit, isActive: true })
      setLimitDraft(null)
      setError(null)
      notifySuccess('Per-expense limit saved')
    } catch (err) {
      const message = errorMessage(err, 'Could not save the limit.')
      setError(message)
      notifyError('Failed to save limit', message)
    }
  }

  return (
    <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-[#005390]" />
          Manage Budget · {dept.name}
        </DialogTitle>
        <DialogDescription>
          Set the most one expense may cost before it needs approval. An expense above the limit, or above what the
          department has available in petty cash, goes to the person&apos;s Reports to.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-5">
        <div>
          <Label htmlFor="budget-property" className="block text-xs font-semibold text-gray-700 mb-1.5">
            Property
          </Label>
          <Select
            value={locationId || undefined}
            onValueChange={(val) => {
              setLocationId(val || '')
              setLimitDraft(null)
              setError(null)
            }}
          >
            <SelectTrigger id="budget-property" className={triggerClass}>
              <SelectValue placeholder="Choose a property" />
            </SelectTrigger>
            <SelectContent>
              {locations.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.property_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-1 text-[11px] font-medium text-gray-500">
            The department is the same everywhere, but its budget is kept for each property.
          </p>
        </div>

        {!locationId ? (
          <p className="text-xs font-semibold text-amber-600">Choose a property to manage its budget.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Available</p>
                <p
                  className={`mt-1 text-xl font-bold ${available < 0 ? 'text-rose-600' : 'text-gray-900'}`}
                  data-testid="budget-available"
                >
                  {isLoading ? '…' : formatCurrencyINR(available)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-gray-500">
                  {available < 0
                    ? 'Spent more than was added. Add money with a petty cash entry.'
                    : `Petty cash balance of ${dept.name}${propertyName ? ` at ${propertyName}` : ''}`}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Per-expense limit</p>
                <p className="mt-1 text-xl font-bold text-gray-900" data-testid="budget-limit">
                  {isLoading ? '…' : budget?.expenseLimit == null ? 'No limit' : formatCurrencyINR(budget.expenseLimit)}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-gray-200 p-4">
              <p className="text-sm font-semibold text-gray-900">Per-expense limit</p>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    id="budget-limit-input"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    placeholder="No limit"
                    aria-label="Per-expense limit"
                    value={limitText}
                    onChange={(e) => {
                      setLimitDraft(e.target.value)
                      setError(null)
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="primary"
                  onClick={saveLimit}
                  isLoading={saveBudget.isPending}
                  disabled={limitDraft === null || limitDraft === savedLimit}
                >
                  Save limit
                </Button>
              </div>
              <p className="text-[11px] font-medium text-gray-500">
                An expense of more than this needs approval, even when there is enough money. Leave empty for no limit.
              </p>
            </div>
          </>
        )}
      </div>

      {error && <p className="text-xs font-semibold text-red-500">{error}</p>}

      <DialogFooter>
        <Button variant="cancel" type="button" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
