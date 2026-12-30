import { useMemo, useState, type MouseEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ExternalLink, FilterX, Pencil, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/ui/data-table'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useDebounce } from '@/hooks/useDebounce'
import { usePettyCashCategories, usePettyCashEntries } from '@/hooks/react-query/pettyCash'
import type { PettyCashEntry, PettyCashPaymentMode, PettyCashType, ResidentDueStatus } from '@/lib/types/pettyCash'
import { PAYMENT_MODES, PAYMENT_MODE_LABELS, formatCurrencyINR, formatDateDisplay, userDisplayName } from '../constants'
import { ResidentDueCell, ResidentDueFilter } from './ResidentDue'
import TableFooter from './TableFooter'

const PAGE_SIZE = 10
const ALL = 'ALL'

/** Runs a row action without also triggering the row's own click. */
const stop = (e: MouseEvent, action: () => void) => {
  e.stopPropagation()
  action()
}

interface PettyCashLogProps {
  /** Only this department's entries ('general' = none), or all when null. */
  departmentId: string | null
  canUpdate: boolean
  canDelete: boolean
  onEdit: (entry: PettyCashEntry) => void
  onDelete: (entry: PettyCashEntry) => void
}

/** The petty cash log: every entry of the property, newest first, with filters. */
const PettyCashLog = ({ departmentId, canUpdate, canDelete, onEdit, onDelete }: PettyCashLogProps) => {
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 400)
  const [type, setType] = useState<PettyCashType | typeof ALL>(ALL)
  const [categoryId, setCategoryId] = useState<string>(ALL)
  const [paymentMode, setPaymentMode] = useState<PettyCashPaymentMode | typeof ALL>(ALL)
  const [residentDue, setResidentDue] = useState<ResidentDueStatus | typeof ALL>(ALL)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [pageIndex, setPageIndex] = useState(0)

  const { data: categoriesData } = usePettyCashCategories()
  const categories = categoriesData?.data?.categories ?? []

  const { data, isLoading, isError, refetch } = usePettyCashEntries({
    page: pageIndex + 1,
    limit: PAGE_SIZE,
    ...(departmentId && { departmentId }),
    ...(debouncedSearch && { search: debouncedSearch }),
    ...(type !== ALL && { type }),
    ...(categoryId !== ALL && { categoryId }),
    ...(paymentMode !== ALL && { paymentMode }),
    ...(residentDue !== ALL && { residentDue }),
    ...(startDate && { startDate }),
    ...(endDate && { endDate }),
  })
  const entries = data?.data?.entries ?? []
  const pagination = data?.data?.pagination

  const hasFilters = !!(
    search ||
    type !== ALL ||
    categoryId !== ALL ||
    paymentMode !== ALL ||
    residentDue !== ALL ||
    startDate ||
    endDate
  )
  const resetFilters = () => {
    setSearch('')
    setType(ALL)
    setCategoryId(ALL)
    setPaymentMode(ALL)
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

  const columns = useMemo<ColumnDef<PettyCashEntry>[]>(
    () => [
      {
        accessorKey: 'date',
        header: 'Date',
        cell: ({ row }) => <span className="whitespace-nowrap">{formatDateDisplay(row.original.date)}</span>,
      },
      {
        accessorKey: 'type',
        header: 'Type',
        cell: ({ row }) => (
          <Badge
            className={row.original.type === 'ADD' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}
          >
            {row.original.type === 'ADD' ? 'Added' : 'Deducted'}
          </Badge>
        ),
      },
      {
        accessorKey: 'category',
        header: 'Category',
        cell: ({ row }) => (
          <div className="min-w-28">
            <span className="inline-flex rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">
              {row.original.category}
            </span>
            {row.original.department?.name && (
              <p className="mt-0.5 text-[11px] text-gray-500">{row.original.department.name}</p>
            )}
            {row.original.allocationGroupId && (
              <p className="mt-0.5 text-[11px] text-gray-500">
                Split{row.original.categoryPercentage ? ` · ${Number(row.original.categoryPercentage)}%` : ''}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'amount',
        header: () => <span className="block text-right">Amount</span>,
        cell: ({ row }) => (
          <span
            className={`block whitespace-nowrap text-right font-semibold ${
              row.original.type === 'ADD' ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {row.original.type === 'ADD' ? '+' : '−'}
            {formatCurrencyINR(row.original.amount)}
          </span>
        ),
      },
      {
        id: 'fromResident',
        header: 'Resident payment',
        cell: ({ row }) =>
          row.original.sourceType === 'TICKET_RECOVERY' ? (
            <Badge className="bg-emerald-100 text-emerald-700">
              {row.original.type === 'ADD' ? 'Received from resident' : 'Correction'}
            </Badge>
          ) : (
            <ResidentDueCell due={row.original.residentDue} />
          ),
      },
      {
        accessorKey: 'description',
        header: 'Description',
        cell: ({ row }) => {
          // Vendor, reference and PO numbers, when there are any. Built as a list, never `count && <p>`, which would print "0".
          const details = [
            row.original.expense?.paymentNumber,
            row.original.otherThanPOVendor,
            row.original.referenceNumber && `Ref ${row.original.referenceNumber}`,
            row.original.poNumbers?.length ? `PO ${row.original.poNumbers.join(', ')}` : null,
          ].filter(Boolean)
          return (
            <div className="min-w-48 max-w-sm">
              <p className="line-clamp-2 text-gray-800">{row.original.description}</p>
              {row.original.resident && !row.original.residentDue && (
                <p className="mt-0.5 text-[11px] text-indigo-700">
                  Billed to {`${row.original.resident.firstName} ${row.original.resident.lastName ?? ''}`.trim()} ·{' '}
                  {formatCurrencyINR(row.original.priceToResident ?? row.original.amount)}
                  {row.original.invoiced && ' · On invoice'}
                </p>
              )}
              {details.length > 0 && <p className="mt-0.5 text-[11px] text-gray-500">{details.join(' · ')}</p>}
            </div>
          )
        },
      },
      {
        accessorKey: 'paymentMode',
        header: 'Mode',
        // Only a spend has a payment mode.
        cell: ({ row }) => (row.original.type === 'DEDUCT' ? PAYMENT_MODE_LABELS[row.original.paymentMode] : '—'),
      },
      {
        id: 'receipt',
        header: 'Receipt',
        cell: ({ row }) =>
          row.original.pdfUrl ? (
            <a
              href={row.original.pdfUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-xs text-[#005390] hover:underline"
            >
              View <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <span className="text-gray-400">—</span>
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
        cell: ({ row }) => {
          const entry = row.original
          // A payment recorded elsewhere (purchase order, asset service, ticket) is changed there.
          const fromElsewhere = entry.sourceType !== 'MANUAL'
          const onInvoice = !!entry.invoiced
          // A spend is edited as its expense, split or not; a split top-up is deleted and added again.
          const editable = entry.type === 'DEDUCT' ? !!entry.expense : !entry.allocationGroupId
          const canEditRow = canUpdate && editable && !fromElsewhere && !onInvoice
          return (
            <div className="flex items-center justify-end gap-1">
              {canEditRow && (
                <Button variant="ghost" size="sm" aria-label="Edit entry" onClick={(e) => stop(e, () => onEdit(entry))}>
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
              {canDelete && !fromElsewhere && !onInvoice && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Delete entry"
                  className="text-red-600 hover:text-red-700"
                  onClick={(e) => stop(e, () => onDelete(entry))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          )
        },
      },
    ],
    [canUpdate, canDelete, onEdit, onDelete],
  )

  const netSum = entries.reduce((sum, e) => sum + (e.type === 'ADD' ? 1 : -1) * Number(e.amount), 0)

  return (
    <div className="space-y-3">
      <DataTable
        columns={columns}
        data={entries}
        isLoading={isLoading}
        {...(isError ? { error: 'Could not load the cash log.', onRetry: () => void refetch() } : {})}
        searchValue={search}
        onSearchChange={onFilter(setSearch)}
        searchPlaceholder="Search description, reference, vendor..."
        filterActions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={type} onValueChange={(v) => v && onFilter(setType)(v as PettyCashType | typeof ALL)}>
              <SelectTrigger className="w-32">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All types</SelectItem>
                <SelectItem value="ADD">Added</SelectItem>
                <SelectItem value="DEDUCT">Deducted</SelectItem>
              </SelectContent>
            </Select>
            <Select value={categoryId} onValueChange={(v) => v && onFilter(setCategoryId)(v)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All categories</SelectItem>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={paymentMode}
              onValueChange={(v) => v && onFilter(setPaymentMode)(v as PettyCashPaymentMode | typeof ALL)}
            >
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Mode" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All modes</SelectItem>
                {PAYMENT_MODES.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {PAYMENT_MODE_LABELS[mode]}
                  </SelectItem>
                ))}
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
        pageSize={PAGE_SIZE}
        pageIndex={pageIndex}
        pageCount={pagination?.totalPages ?? 1}
        totalCount={pagination?.total ?? 0}
        onPageChange={setPageIndex}
        getRowId={(row) => row.id}
      />
      <TableFooter shown={entries.length} total={pagination?.total ?? 0} netSum={netSum} />
    </div>
  )
}

export default PettyCashLog
