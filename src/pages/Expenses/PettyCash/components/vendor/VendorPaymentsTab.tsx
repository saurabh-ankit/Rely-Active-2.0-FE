import { useCallback, useMemo, useState, type MouseEvent } from 'react'
import type { ColumnDef, OnChangeFn, SortingState } from '@tanstack/react-table'
import { Banknote, Download, Eye, FilterX, Pencil, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DataTable } from '@/components/ui/data-table'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useExportVendorPayments, useVendorPayments } from '@/hooks/react-query/vendorPayment'
import { useDebounce } from '@/hooks/useDebounce'
import type { ResidentDueStatus } from '@/lib/types/pettyCash'
import type {
  VendorFundingSource,
  VendorPayment,
  VendorPaymentQueryParams,
  VendorPaymentSortField,
  VendorPaymentStatus,
} from '@/lib/types/vendorPayment'
import { cn } from '@/lib/utils'
import { formatCurrencyINR, formatDateDisplay, userDisplayName } from '../../constants'
import OutsourcedAccount, { type OutsourcedPerson } from '../outsourced/OutsourcedAccount'
import type { PayTarget } from '../pay/payables'
import { ResidentDueCell, ResidentDueFilter } from '../ResidentDue'
import SearchableSelect from '../SearchableSelect'
import TableFooter from '../TableFooter'
import {
  FUNDING_SOURCE_LABELS,
  VENDOR_FORM_PAYMENT_MODES,
  VENDOR_PAYMENT_MODE_LABELS,
  VENDOR_STATUSES,
  VENDOR_PAID_LABELS,
  VENDOR_STATUS_STYLES,
  isNoVendorName,
} from '../../vendorConstants'

const PAGE_SIZE = 10
const ALL = 'ALL'
type RecordKind = NonNullable<VendorPaymentQueryParams['poLinked']> | typeof ALL

/** Table column id → the field the server sorts by. */
const SORT_FIELDS: Record<string, VendorPaymentSortField> = {
  paymentNumber: 'paymentNumber',
  expenseDate: 'expenseDate',
  vendor: 'vendorName',
  category: 'categoryName',
  payable: 'payableAmount',
  paid: 'paidAmount',
  status: 'paymentStatus',
  addedBy: 'addedBy',
}

const stop = (e: MouseEvent, action: () => void) => {
  e.stopPropagation()
  action()
}

const leftToPay = (record: VendorPayment) => Number(record.payableAmount) - Number(record.paidAmount)

interface VendorPaymentsTabProps {
  locationId: string
  /** Only this department's payments ('general' = none), or all when null. */
  departmentId: string | null
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  /** Pay what a record still owes. */
  onPay: (target: PayTarget) => void
  /** Pay the outsourced person for one ticket. */
  onPayTicket: (ticketId: string) => void
  onView: (record: VendorPayment) => void
  onEdit: (record: VendorPayment) => void
  onDelete: (record: VendorPayment) => void
}

const Metric = ({ label, value, tone, note }: { label: string; value: string; tone: string; note?: string }) => (
  <div className={cn('rounded-xl border p-4', tone)}>
    <p className="text-xs font-medium text-gray-600">{label}</p>
    <p className="mt-1 text-lg font-bold text-gray-900 sm:text-xl">{value}</p>
    {note && <p className="mt-0.5 text-[11px] text-gray-600">{note}</p>}
  </div>
)

/** The vendor payments register: bills and payments of the property, with totals, filters and export. */
const VendorPaymentsTab = ({
  locationId,
  departmentId,
  canCreate,
  canUpdate,
  canDelete,
  onPay,
  onPayTicket,
  onView,
  onEdit,
  onDelete,
}: VendorPaymentsTabProps) => {
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 400)
  const [status, setStatus] = useState<VendorPaymentStatus | typeof ALL>(ALL)
  const [vendorName, setVendorName] = useState(ALL)
  const [category, setCategory] = useState(ALL)
  const [paymentMode, setPaymentMode] = useState(ALL)
  const [funding, setFunding] = useState<VendorFundingSource | typeof ALL>(ALL)
  const [poLinked, setPoLinked] = useState<RecordKind>(ALL)
  const [residentDue, setResidentDue] = useState<ResidentDueStatus | typeof ALL>(ALL)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [pageIndex, setPageIndex] = useState(0)
  // The outsourced person whose statement is open in place of the register.
  const [account, setAccount] = useState<OutsourcedPerson | null>(null)
  const [sorting, setSorting] = useState<SortingState>([{ id: 'expenseDate', desc: true }])

  const sort = sorting[0]
  const sortBy = sort ? SORT_FIELDS[sort.id] : undefined
  const filters: VendorPaymentQueryParams = {
    ...(departmentId && { departmentId }),
    ...(debouncedSearch && { search: debouncedSearch }),
    ...(status !== ALL && { paymentStatus: status }),
    ...(vendorName !== ALL && { vendorName }),
    ...(category !== ALL && { category }),
    ...(paymentMode !== ALL && { paymentMode }),
    ...(funding !== ALL && { fundingSource: funding }),
    ...(poLinked !== ALL && { poLinked }),
    ...(residentDue !== ALL && { residentDue }),
    ...(startDate && { startDate }),
    ...(endDate && { endDate }),
    ...(sortBy && { sortBy, sortOrder: sort?.desc ? ('DESC' as const) : ('ASC' as const) }),
  }

  const { data, isLoading, isError, refetch } = useVendorPayments({ ...filters, page: pageIndex + 1, limit: PAGE_SIZE })
  const exportMutation = useExportVendorPayments()
  const list = data?.data
  const summary = list?.summary
  const options = list?.filterOptions

  const hasFilters = !!(
    search ||
    status !== ALL ||
    vendorName !== ALL ||
    category !== ALL ||
    paymentMode !== ALL ||
    funding !== ALL ||
    poLinked !== ALL ||
    residentDue !== ALL ||
    startDate ||
    endDate
  )
  const resetFilters = () => {
    setSearch('')
    setStatus(ALL)
    setVendorName(ALL)
    setCategory(ALL)
    setPaymentMode(ALL)
    setFunding(ALL)
    setPoLinked(ALL)
    setResidentDue(ALL)
    setStartDate('')
    setEndDate('')
    setPageIndex(0)
  }
  const onFilter =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setPageIndex(0)
    }
  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    setSorting(updater)
    setPageIndex(0)
  }

  const payAction = useCallback(
    (record: VendorPayment): (() => void) | null => {
      if (record.sourceType === 'MANUAL') return () => onPay({ kind: 'BILL', itemId: record.id })
      if (record.sourceType === 'PO' && record.poId) return () => onPay({ kind: 'PO', itemId: record.poId! })
      if (record.sourceType === 'ASSET' && record.serviceLogId) {
        return () => onPay({ kind: 'SERVICE', itemId: record.serviceLogId! })
      }
      if (record.sourceType === 'TICKET' && record.ticket) return () => onPayTicket(record.ticket!.id)
      return null
    },
    [onPay, onPayTicket],
  )

  const columns = useMemo<ColumnDef<VendorPayment>[]>(
    () => [
      {
        id: 'paymentNumber',
        header: 'Payment no.',
        cell: ({ row }) => <span className="whitespace-nowrap font-medium">{row.original.paymentNumber}</span>,
      },
      {
        id: 'expenseDate',
        header: 'Date',
        cell: ({ row }) => <span className="whitespace-nowrap">{formatDateDisplay(row.original.expenseDate)}</span>,
      },
      {
        id: 'vendor',
        header: 'Vendor',
        cell: ({ row }) => (
          <div className="min-w-32">
            {row.original.ticket ? (
              <button
                type="button"
                title="Open statement"
                className="text-left font-medium text-[#005390] hover:underline"
                onClick={(e) =>
                  stop(e, () =>
                    setAccount({ vendorUserId: row.original.ticket!.vendorUserId, name: row.original.vendorName }),
                  )
                }
              >
                {row.original.vendorName}
              </button>
            ) : (
              <p className={isNoVendorName(row.original.vendorName) ? 'text-gray-500' : 'font-medium text-gray-900'}>
                {isNoVendorName(row.original.vendorName) ? 'No vendor' : row.original.vendorName}
              </p>
            )}
            <p className="text-[11px] text-gray-500">
              {row.original.sourceType === 'TICKET'
                ? 'Outsourced staff'
                : row.original.vendorType === 'REGISTERED'
                  ? 'Registered'
                  : !isNoVendorName(row.original.vendorName) && 'Direct'}
              {row.original.sourceType === 'PETTY_CASH' && ' from cash log'}
              {row.original.sourceType === 'ASSET' && ' · asset service'}
              {row.original.poNumber && ` · ${row.original.poNumber}`}
            </p>
          </div>
        ),
      },
      {
        id: 'category',
        header: 'Category',
        cell: ({ row }) => (
          <span className="inline-flex rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">
            {row.original.categoryName}
          </span>
        ),
      },
      {
        id: 'payable',
        header: () => <span className="block text-right">Payable</span>,
        cell: ({ row }) => (
          <span className="block whitespace-nowrap text-right font-medium">
            {formatCurrencyINR(row.original.payableAmount)}
          </span>
        ),
      },
      {
        id: 'paid',
        header: () => <span className="block text-right">Paid</span>,
        cell: ({ row }) => (
          <span className="block whitespace-nowrap text-right font-medium text-emerald-700">
            {formatCurrencyINR(row.original.paidAmount)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Vendor payment',
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <Badge className={VENDOR_STATUS_STYLES[row.original.paymentStatus]}>
              {VENDOR_PAID_LABELS[row.original.paymentStatus]}
            </Badge>
            {leftToPay(row.original) > 0.01 && (
              <p className="mt-0.5 text-xs font-medium text-gray-800">
                {formatCurrencyINR(leftToPay(row.original))} to pay
              </p>
            )}
          </div>
        ),
      },
      {
        id: 'fromResident',
        header: 'Resident payment',
        enableSorting: false,
        cell: ({ row }) => <ResidentDueCell due={row.original.residentDue} />,
      },
      {
        id: 'particulars',
        header: 'Particulars',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="min-w-44 max-w-xs">
            <p className="line-clamp-2 text-gray-800">{row.original.particulars}</p>
            {row.original.billNumber && <p className="text-[11px] text-gray-500">Bill {row.original.billNumber}</p>}
          </div>
        ),
      },
      {
        id: 'mode',
        header: 'Mode',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <p>
              {row.original.paymentMode
                ? (VENDOR_PAYMENT_MODE_LABELS[row.original.paymentMode] ?? row.original.paymentMode)
                : '—'}
            </p>
            {Number(row.original.paidAmount) > 0 && (
              <p className="text-[11px] text-gray-500">{FUNDING_SOURCE_LABELS[row.original.fundingSource]}</p>
            )}
          </div>
        ),
      },
      {
        id: 'addedBy',
        header: 'Added by',
        cell: ({ row }) => <span className="whitespace-nowrap">{userDisplayName(row.original.createdByUser)}</span>,
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const record = row.original
          // A purchase order's (or an asset service's) amounts follow its source; it is paid (or voided) through "Pay", not edited.
          const fromPo = record.sourceType === 'PO'
          const fromService = record.sourceType === 'ASSET'
          const fromTicket = record.sourceType === 'TICKET'
          const followsSource = fromPo || fromService || fromTicket
          const owing = leftToPay(record) > 0.01
          const pay = owing ? payAction(record) : null
          return (
            <div className="flex items-center justify-end gap-1">
              <Button
                variant="ghost"
                size="sm"
                aria-label="View details"
                onClick={(e) => stop(e, () => onView(record))}
              >
                <Eye className="h-4 w-4" />
              </Button>
              {canCreate && pay && (
                <Button variant="ghost" size="sm" aria-label="Pay" title="Pay" onClick={(e) => stop(e, pay)}>
                  <Banknote className="h-4 w-4" />
                </Button>
              )}
              {canUpdate && !followsSource && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Edit expense"
                  onClick={(e) => stop(e, () => onEdit(record))}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
              {canDelete && !followsSource && !record.invoiced && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Delete expense"
                  className="text-red-600 hover:text-red-700"
                  onClick={(e) => stop(e, () => onDelete(record))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          )
        },
      },
    ],
    [canCreate, canUpdate, canDelete, onView, payAction, onEdit, onDelete],
  )

  const statusCount = (s: VendorPaymentStatus) =>
    !summary
      ? 0
      : s === 'UNPAID'
        ? summary.unpaidCount
        : s === 'PARTIALLY_PAID'
          ? summary.partialCount
          : s === 'UNDER_VERIFICATION'
            ? summary.verificationCount
            : summary.paidCount

  if (account) {
    return (
      <OutsourcedAccount
        locationId={locationId}
        person={account}
        canPay={canCreate}
        canVoid={canDelete}
        onBack={() => setAccount(null)}
      />
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-900">Expenses summary</h3>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={exportMutation.isPending}
                onClick={() => exportMutation.mutate(filters)}
              >
                <Download className="mr-1.5 h-4 w-4" />
                {exportMutation.isPending ? 'Exporting...' : 'Export XLSX'}
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Metric
              label="Payable to vendors"
              value={formatCurrencyINR(summary?.totalPayable)}
              tone="border-blue-100 bg-blue-50"
            />
            <Metric
              label="Paid to vendors"
              value={formatCurrencyINR(summary?.totalPaid)}
              tone="border-emerald-100 bg-emerald-50"
            />
            <Metric
              label="Still to pay vendors"
              value={formatCurrencyINR(summary?.outstandingPayable)}
              tone="border-rose-100 bg-rose-50"
            />
            <Metric
              label="Spent from Petty Cash"
              value={formatCurrencyINR(summary?.pettyCashSpent)}
              tone="border-violet-100 bg-violet-50"
            />
            <Metric
              label="Still to receive from residents"
              value={formatCurrencyINR(summary?.residentOutstanding)}
              tone="border-amber-100 bg-amber-50"
              {...(summary?.residentNotBilled
                ? { note: `${formatCurrencyINR(summary.residentNotBilled)} not billed yet` }
                : {})}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {VENDOR_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => onFilter(setStatus)(status === s ? ALL : s)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  status === s ? 'border-[#2a517c] bg-[#2a517c] text-white' : 'bg-white text-gray-700 hover:bg-gray-50',
                )}
              >
                {VENDOR_PAID_LABELS[s]}
                <span className={cn('rounded-full px-1.5 text-[11px]', status === s ? 'bg-white/20' : 'bg-gray-100')}>
                  {statusCount(s)}
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        data={list?.records ?? []}
        isLoading={isLoading}
        {...(isError ? { error: 'Could not load the expenses.', onRetry: () => void refetch() } : {})}
        searchValue={search}
        onSearchChange={onFilter(setSearch)}
        searchPlaceholder="Search vendor, bill, particulars, reference..."
        onRowClick={onView}
        filterActions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={vendorName} onValueChange={(v) => v && onFilter(setVendorName)(v)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Vendor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All vendors</SelectItem>
                {(options?.vendors ?? []).map((v) => (
                  <SelectItem key={v} value={v}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <SearchableSelect
              aria-label="Category"
              className="w-40"
              groups={[
                { key: ALL, items: [{ value: ALL, label: 'All categories' }] },
                { key: 'categories', items: (options?.categories ?? []).map((c) => ({ value: c, label: c })) },
              ]}
              value={category}
              onValueChange={onFilter(setCategory)}
              placeholder="Category"
              searchPlaceholder="Search category..."
            />
            <Select value={paymentMode} onValueChange={(v) => v && onFilter(setPaymentMode)(v)}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Mode" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All modes</SelectItem>
                {VENDOR_FORM_PAYMENT_MODES.map((m) => (
                  <SelectItem key={m} value={m}>
                    {VENDOR_PAYMENT_MODE_LABELS[m]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={funding}
              onValueChange={(v) => v && onFilter(setFunding)(v as VendorFundingSource | typeof ALL)}
            >
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Paid from" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any source</SelectItem>
                {(Object.keys(FUNDING_SOURCE_LABELS) as VendorFundingSource[]).map((f) => (
                  <SelectItem key={f} value={f}>
                    {FUNDING_SOURCE_LABELS[f]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={poLinked} onValueChange={(v) => v && onFilter(setPoLinked)(v as RecordKind)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Source" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All records</SelectItem>
                <SelectItem value="PO">Purchase orders</SelectItem>
                <SelectItem value="OUTSOURCED">Outsourced staff</SelectItem>
                <SelectItem value="NON_PO">Other expenses</SelectItem>
              </SelectContent>
            </Select>
            <ResidentDueFilter value={residentDue} onChange={onFilter(setResidentDue)} />
            <DatePicker
              value={startDate}
              onChange={onFilter(setStartDate)}
              maxDate={endDate || new Date()}
              placeholder="From date"
              className="w-[140px]"
            />
            <DatePicker
              value={endDate}
              onChange={onFilter(setEndDate)}
              minDate={startDate}
              maxDate={new Date()}
              placeholder="To date"
              className="w-[140px]"
            />
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <FilterX className="mr-1.5 h-4 w-4" />
                Clear
              </Button>
            )}
          </div>
        }
        manualPagination
        manualSorting
        sorting={sorting}
        onSortingChange={onSortingChange}
        pageSize={PAGE_SIZE}
        pageIndex={pageIndex}
        pageCount={list?.pagination.totalPages ?? 1}
        totalCount={list?.pagination.total ?? 0}
        onPageChange={setPageIndex}
        getRowId={(row) => row.id}
      />
      <TableFooter
        shown={list?.records.length ?? 0}
        total={list?.pagination.total ?? 0}
        netSum={(list?.records ?? []).reduce((sum, r) => sum + Number(r.paidAmount), 0)}
        label="Paid (visible rows)"
      />
    </div>
  )
}

export default VendorPaymentsTab
