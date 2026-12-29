import { useState, type FormEvent } from 'react'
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
import { useDepartmentBudgetQuery, useSaveDepartmentBudgetMutation } from '@/hooks/react-query/departmentBudget'
import { notifySuccess } from '@/utils/toast'
import { formatCurrencyINR } from '../constants'

interface SpendingLimitDialogProps {
  department: { id: string; name: string }
  /** The property the limit is for: each has its own. */
  locationId: string
  onClose: () => void
}

/**
 * The most a department may spend at once before it needs approval, at one property. Super Admins only.
 * Mount it fresh for each opening.
 */
const SpendingLimitDialog = ({ department, locationId, onClose }: SpendingLimitDialogProps) => {
  const { data: budget, isLoading, isError, refetch } = useDepartmentBudgetQuery(department.id, locationId)
  const save = useSaveDepartmentBudgetMutation()

  // The limit being typed; null until touched, so it follows what is saved. A switched-off one limits nothing.
  const [draft, setDraft] = useState<string | null>(null)
  const saved = budget?.isActive && budget.expenseLimit != null ? String(budget.expenseLimit) : ''
  const text = draft ?? saved
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const limit = text.trim() ? Number(text) : null
    if (limit !== null && !(limit > 0)) {
      setError('Enter more than zero, or leave it empty for no limit.')
      return
    }
    try {
      await save.mutateAsync({ departmentId: department.id, locationId, expenseLimit: limit, isActive: true })
      notifySuccess(
        limit === null
          ? `${department.name} has no spending limit now`
          : `Spending limit of ${department.name} is ${formatCurrencyINR(limit)}`,
      )
      onClose()
    } catch (err) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Could not save the limit. Try again.',
      )
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>Spending limit · {department.name}</DialogTitle>
            <DialogDescription>
              A single payment above this needs approval first, from petty cash or the bank. It goes to the
              person&apos;s Reports to.
            </DialogDescription>
          </DialogHeader>

          {isError ? (
            <div className="flex items-center gap-2 text-sm">
              <p className="text-red-600">The limit could not be loaded.</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="limit-amount">Limit per expense (₹)</Label>
              <Input
                id="limit-amount"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder={isLoading ? 'Loading...' : 'No limit'}
                disabled={!locationId || isLoading}
                value={text}
                aria-invalid={!!error}
                aria-describedby="limit-help"
                onChange={(e) => {
                  setDraft(e.target.value)
                  setError(null)
                }}
              />
              <p id="limit-help" className="text-xs text-gray-500">
                Leave empty for no limit.
              </p>
              {error && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {error}
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="cancel" onClick={onClose} disabled={save.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={save.isPending}
              disabled={!locationId || isLoading || isError || text === saved}
            >
              Save limit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default SpendingLimitDialog
