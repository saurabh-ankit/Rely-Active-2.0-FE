import { AlertTriangle, Wallet } from 'lucide-react'
import { useExpenseBudgets } from '@/hooks/react-query/expenseApproval'
import { useAuth } from '@/hooks/useAuth'
import { formatCurrencyINR } from '../../constants'

interface BudgetHintProps {
  /** The department the money comes from (its category's); nothing shows without one. */
  departmentId: string | null | undefined
  departmentName?: string | null
  /** What is being spent now. */
  amount: number
}

/**
 * Under an amount field: the department's limit and available amount, and a warning when this expense
 * would be sent for approval instead of recorded. Super Admins are never held, so they see nothing.
 */
const BudgetHint = ({ departmentId, departmentName, amount }: BudgetHintProps) => {
  const { isSuperAdmin } = useAuth()
  const { data: budgets } = useExpenseBudgets(!!departmentId && !isSuperAdmin)
  const budget = departmentId ? budgets?.find((b) => b.departmentId === departmentId && b.isActive) : undefined
  if (!budget || isSuperAdmin) return null

  const overLimit = budget.expenseLimit != null && amount > budget.expenseLimit
  const overBudget = amount > budget.availableAmount
  const name = departmentName || 'This department'

  if (amount > 0 && (overLimit || overBudget)) {
    return (
      <p
        role="status"
        className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-800"
      >
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          {[
            overLimit && `more than the ${formatCurrencyINR(budget.expenseLimit)} per-expense limit`,
            overBudget && `more than the ${formatCurrencyINR(budget.availableAmount)} available`,
          ]
            .filter(Boolean)
            .join(' and ')
            .replace(/^./, (c) => c.toUpperCase())}{' '}
          for {name}. It will not be recorded yet: it is sent to your Reports to for approval.
        </span>
      </p>
    )
  }

  return (
    <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
      <Wallet className="h-3.5 w-3.5" aria-hidden />
      {name}: {formatCurrencyINR(budget.availableAmount)} available
      {budget.expenseLimit != null && `, up to ${formatCurrencyINR(budget.expenseLimit)} per expense`}
    </p>
  )
}

export default BudgetHint
