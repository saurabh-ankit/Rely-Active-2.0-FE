import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ChevronRight, FilterX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/ui/data-table'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useExpenseApprovals } from '@/hooks/react-query/expenseApproval'
import { useDebounce } from '@/hooks/useDebounce'
import type { ExpenseApprovalRequest, ExpenseApprovalScope, ExpenseApprovalStatus } from '@/lib/types/expenseApproval'
import { formatCurrencyINR, formatDateDisplay } from '../../constants'
import ApprovalDetailDialog from './ApprovalDetailDialog'
import { reasonChip, SOURCE_LABEL, STATUS_LABEL, STATUS_STYLE } from './approvalLabels'

const PAGE_SIZE = 10
const ALL = 'ALL'

interface ApprovalsTabProps {
  /** Can this person decide requests sent to them (an admin)? Others only see their own. */
  canDecide: boolean
  /** A Super Admin can also see every request of the property. */
  canSeeAll: boolean
  /** Open this request at once (a notification link). */
  initialRequestId?: string | null
}

const CountBadge = ({ value }: { value: number }) =>
  value > 0 ? (
    <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 text-[10px] font-bold text-amber-700">{value}</span>
  ) : null

/** Department Budget & Expense → Approvals: expenses held because they are over a department's limit or budget. */
const ApprovalsTab = ({ canDecide, canSeeAll, initialRequestId = null }: ApprovalsTabProps) => {
  const [scope, setScope] = useState<ExpenseApprovalScope>(canSeeAll ? 'all' : canDecide ? 'assigned' : 'mine')
  const [status, setStatus] = useState<ExpenseApprovalStatus | typeof ALL>(canDecide && !canSeeAll ? 'PENDING' : ALL)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 400)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [pageIndex, setPageIndex] = useState(0)
  // A link from a notification opens its request (the page remounts this tab, keyed by the link, for a new one).
  const [openId, setOpenId] = useState<string | null>(initialRequestId)

  const { data, isLoading, isError, refetch } = useExpenseApprovals({
    scope,
    page: pageIndex + 1,
    limit: PAGE_SIZE,
    ...(status !== ALL && { status }),
    ...(debouncedSearch && { search: debouncedSearch }),
    ...(from && { from }),
    ...(to && { to }),
  })

  const onFilter =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setPageIndex(0)
    }
  const hasFilters = !!(search || from || to)
  const clearFilters = () => {
    setSearch('')
    setFrom('')
    setTo('')
    setPageIndex(0)
  }

  const pickScope = (next: ExpenseApprovalScope) => {
    setScope(next)
    setStatus(next === 'mine' ? ALL : 'PENDING')
    setPageIndex(0)
  }

  const columns = useMemo<ColumnDef<ExpenseApprovalRequest>[]>(
    () => [
      {
        id: 'requested',
        header: 'Requested',
        cell: ({ row }) => <span className="text-xs text-slate-600">{formatDateDisplay(row.original.createdAt)}</span>,
      },
      {
        id: 'expense',
        header: 'Expense',
        cell: ({ row }) => (
          <div className="min-w-[180px]">
            <p className="text-sm font-semibold text-slate-900">{row.original.summary}</p>
            <p className="text-xs text-slate-500">{SOURCE_LABEL[row.original.sourceType]}</p>
          </div>
        ),
      },
      {
        id: 'department',
        header: 'Department',
        cell: ({ row }) => <span className="text-sm text-slate-700">{row.original.department.name}</span>,
      },
      {
        id: 'amount',
        header: 'Amount',
        cell: ({ row }) => (
          <span className="text-sm font-semibold text-slate-900">{formatCurrencyINR(row.original.amount)}</span>
        ),
      },
      {
        id: 'why',
        header: 'Why',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.reasons.map((reason) => (
              <span
                key={reason}
                className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700"
              >
                {reasonChip(reason)}
              </span>
            ))}
          </div>
        ),
      },
      {
        id: 'requester',
        header: 'Requested by',
        cell: ({ row }) => <span className="text-sm text-slate-700">{row.original.requester.name ?? '—'}</span>,
      },
      {
        id: 'approver',
        header: 'Sent to',
        cell: ({ row }) => (
          <span className="text-sm text-slate-700">{row.original.approver?.name ?? 'Property admins'}</span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[row.original.status]}`}>
            {STATUS_LABEL[row.original.status]}
          </span>
        ),
      },
      {
        id: 'open',
        header: '',
        cell: () => <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden />,
      },
    ],
    [],
  )

  const tab = (value: ExpenseApprovalScope, label: string, count?: number) => (
    <button
      key={value}
      type="button"
      onClick={() => pickScope(value)}
      aria-pressed={scope === value}
      className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
        scope === value ? 'bg-[#005390] text-white' : 'text-slate-600 hover:bg-slate-50'
      }`}
    >
      {label}
      {count !== undefined && scope !== value && <CountBadge value={count} />}
    </button>
  )

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        An expense above a department&apos;s per-expense limit, or above what it has available, is not recorded until
        the person it was sent to approves it.
      </p>
      <DataTable
        columns={columns}
        data={data?.items ?? []}
        isLoading={isLoading}
        {...(isError ? { error: 'Could not load the requests.', onRetry: () => void refetch() } : {})}
        searchValue={search}
        onSearchChange={onFilter(setSearch)}
        searchPlaceholder="Search expense, department, requested by..."
        filterActions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Only an approver has two lists to switch between. A Super Admin sees everything in one list, and
                everyone else only their own requests. */}
            {canDecide && !canSeeAll && (
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
                {tab('assigned', 'Needs my approval', data?.counts.assignedPending)}
                {tab('mine', 'My requests', data?.counts.minePending)}
              </div>
            )}
            {canSeeAll && (data?.counts.allPending ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => {
                  setStatus('PENDING')
                  setPageIndex(0)
                }}
                className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-200"
              >
                {data?.counts.allPending} pending
              </button>
            )}
            <Select
              value={status}
              onValueChange={(v) => {
                if (!v) return
                setStatus(v as ExpenseApprovalStatus | typeof ALL)
                setPageIndex(0)
              }}
            >
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All statuses</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <DatePicker
              value={from}
              onChange={onFilter(setFrom)}
              maxDate={to || new Date()}
              placeholder="From date"
              className="w-[140px]"
            />
            <DatePicker
              value={to}
              onChange={onFilter(setTo)}
              minDate={from}
              maxDate={new Date()}
              placeholder="To date"
              className="w-[140px]"
            />
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <FilterX className="mr-1.5 h-4 w-4" />
                Clear
              </Button>
            )}
          </div>
        }
        manualPagination
        pageSize={PAGE_SIZE}
        pageIndex={pageIndex}
        pageCount={data?.pagination.totalPages ?? 1}
        totalCount={data?.pagination.total ?? 0}
        onPageChange={setPageIndex}
        getRowId={(row) => row.id}
        onRowClick={(row) => setOpenId(row.id)}
      />
      {openId && <ApprovalDetailDialog requestId={openId} onClose={() => setOpenId(null)} />}
    </div>
  )
}

export default ApprovalsTab
