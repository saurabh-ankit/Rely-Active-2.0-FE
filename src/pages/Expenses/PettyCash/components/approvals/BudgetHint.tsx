import { AlertTriangle, Wallet } from 'lucide-react'
import { useExpenseBudgets } from '@/hooks/react-query/expenseApproval'
import { useAuth } from '@/hooks/useAuth'
import { formatCurrencyINR } from '../../constants'

interface BudgetHintProps {
  /** The department the money is booked to (its category's). */
  departmentId: string | null | undefined
  departmentName?: string | null
  /** What is being spent now. */
  amount: number
  /** The petty cash category the money is taken from; left out when it is not (bank, or a cheque). */
  cash?: { name: string; balance: number } | null
}

/**
 * Under an amount field, the two checks every payment goes through: petty cash must hold enough (else it is
 * refused), and more than the department's per-expense limit is sent for approval instead of recorded.
 * Super Admins are never held for approval, but the cash has to be there for them too.
 */
const BudgetHint = ({ departmentId, departmentName, amount, cash }: BudgetHintProps) => {
  const { isSuperAdmin } = useAuth()
  const { data: budgets } = useExpenseBudgets(!!departmentId && !isSuperAdmin)
  const budget =
    departmentId && !isSuperAdmin ? budgets?.find((b) => b.departmentId === departmentId && b.isActive) : undefined
  const limit = budget?.expenseLimit ?? null
  const name = departmentName || 'This department'

  if (cash && amount > cash.balance) {
    return (
      <p
        role="status"
        className="flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-medium text-red-700"
      >
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          Not enough petty cash in {cash.name}: {formatCurrencyINR(cash.balance)} available. Add money to it or choose
          another category.
        </span>
      </p>
    )
  }

  if (limit != null && amount > limit) {
    return (
      <p
        role="status"
        className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-800"
      >
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          More than the {formatCurrencyINR(limit)} spending limit for {name}. It will not be recorded yet: it is sent to
          your Reports to for approval.
        </span>
      </p>
    )
  }

  const facts = [
    cash && `${cash.name}: ${formatCurrencyINR(cash.balance)} available`,
    limit != null && `${name}: up to ${formatCurrencyINR(limit)} per expense`,
  ].filter(Boolean)
  if (facts.length === 0) return null
  return (
    <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
      <Wallet className="h-3.5 w-3.5" aria-hidden />
      {facts.join(' · ')}
    </p>
  )
}

export default BudgetHint
