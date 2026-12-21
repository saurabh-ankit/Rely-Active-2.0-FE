import React, { useMemo, useState, type MouseEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Download, ExternalLink, FilterX, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/ui/data-table'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebounce } from '@/hooks/useDebounce'
import {
  useExportResidentPettyCash,
  useResidentPettyCashEntries,
  useResidentPettyCashSummary,
} from '@/hooks/react-query/residentPettyCash'
import type { PettyCashType } from '@/lib/types/pettyCash'
import type { ResidentPettyCashEntry, ResidentPettyCashQueryParams } from '@/lib/types/residentPettyCash'
import { formatCurrencyINR, formatDateDisplay, userDisplayName } from '@/pages/Expenses/PettyCash/constants'
import { ClinicalCard } from './ClinicalShared'
import { DeleteResidentPettyCashDialog } from './DeleteResidentPettyCashDialog'
import { ResidentPettyCashEntryModal } from './ResidentPettyCashEntryModal'

const PAGE_SIZE = 10
const ALL = 'ALL'

const METRICS = [
  { key: 'totalEntries', label: 'Total Entries', bg: 'bg-blue-50', text: 'text-blue-600', currency: false },
  { key: 'totalAdded', label: 'Total Added', bg: 'bg-green-50', text: 'text-green-600', currency: true },
  { key: 'totalDeducted', label: 'Total Deducted', bg: 'bg-red-50', text: 'text-red-600', currency: true },
  { key: 'balance', label: 'Balance', bg: 'bg-purple-50', text: 'text-purple-600', currency: true },
] as const

/** Runs a row action without also triggering the row's own click. */
const stop = (e: MouseEvent, action: () => void) => {
  e.stopPropagation()
  action()
}

interface ResidentPettyCashTabProps {
  residentId: string
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
}

/** The resident's own money: what was added, what was spent, and what is left. */
export const ResidentPettyCashTab: React.FC<ResidentPettyCashTabProps> = ({
  residentId,
  canCreate,
  canUpdate,
  canDelete,
}) => {
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 400)
  const [type, setType] = useState<PettyCashType | typeof ALL>(ALL)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [pageIndex, setPageIndex] = useState(0)

  const [modal, setModal] = useState<{ entry: ResidentPettyCashEntry | null } | null>(null)
  const [deleting, setDeleting] = useState<ResidentPettyCashEntry | null>(null)

  const filters: ResidentPettyCashQueryParams = {
    ...(debouncedSearch && { search: debouncedSearch }),
    ...(type !== ALL && { type }),
    ...(startDate && { startDate }),
    ...(endDate && { endDate }),
  }

  const summaryQuery = useResidentPettyCashSummary(residentId)
  const entriesQuery = useResidentPettyCashEntries(residentId, { page: pageIndex + 1, limit: PAGE_SIZE, ...filters })
  const exportMutation = useExportResidentPettyCash(residentId)
  const summary = summaryQuery.data?.data
  const entries = entriesQuery.data?.data?.entries ?? []
  const pagination = entriesQuery.data?.data?.pagination

  const hasFilters = !!(search || type !== ALL || startDate || endDate)
  const resetFilters = () => {
    setSearch('')
    setType(ALL)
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

  const columns = useMemo<ColumnDef<ResidentPettyCashEntry>[]>(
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
          <span className="inline-flex rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">
            {row.original.category}
          </span>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Description',
        cell: ({ row }) => <p className="line-clamp-2 min-w-48 max-w-sm text-gray-800">{row.original.description}</p>,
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
        id: 'proof',
        header: 'Proof',
        cell: ({ row }) =>
          row.original.proofUrl ? (
            <a
              href={row.original.proofUrl}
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
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            {row.original.invoiced && (
              <Badge className="bg-sky-100 text-sky-700" title="On an invoice, so it can no longer be changed">
                Billed
              </Badge>
            )}
            {canUpdate && !row.original.invoiced && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="Edit entry"
                onClick={(e) => stop(e, () => setModal({ entry: row.original }))}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
            {canDelete && !row.original.invoiced && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="Delete entry"
                className="text-red-600 hover:text-red-700"
                onClick={(e) => stop(e, () => setDeleting(row.original))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [canUpdate, canDelete],
  )

  return (
    <>
      <ClinicalCard
        icon={Wallet}
        iconClassName="text-[#005390]"
        title="Petty Cash"
        count={summary?.totalEntries}
        action={
          <>
            <Button
              variant="outline"
              className="rounded-xl"
              disabled={exportMutation.isPending}
              onClick={() => exportMutation.mutate(filters)}
            >
              <Download className="mr-1.5 h-4 w-4" />
              {exportMutation.isPending ? 'Preparing...' : 'Export PDF'}
            </Button>
            {canCreate && (
              <Button
                variant="primary"
                icon={<Plus className="h-4 w-4" />}
                className="rounded-xl"
                onClick={() => setModal({ entry: null })}
              >
                Add Entry
              </Button>
            )}
          </>
        }
      >
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {METRICS.map((metric) => (
            <div key={metric.key} className={`min-w-0 rounded-lg p-3.5 ${metric.bg}`}>
              <p className="mb-0.5 text-xs text-gray-600 sm:text-sm">{metric.label}</p>
              {summaryQuery.isLoading ? (
                <Skeleton className="mt-1 h-8 w-28" />
              ) : (
                <p className={`truncate text-xl font-bold sm:text-2xl ${metric.text}`}>
                  {metric.currency ? formatCurrencyINR(summary?.[metric.key]) : (summary?.[metric.key] ?? 0)}
                </p>
              )}
            </div>
          ))}
        </div>

        <DataTable
          columns={columns}
          data={entries}
          isLoading={entriesQuery.isLoading}
          {...(entriesQuery.isError
            ? { error: 'Could not load the petty cash entries.', onRetry: () => void entriesQuery.refetch() }
            : {})}
          searchValue={search}
          onSearchChange={onFilter(setSearch)}
          searchPlaceholder="Search description or category..."
          filterActions={
            <div className="flex flex-wrap items-center gap-2">
              <Select value={type} onValueChange={(v) => v && onFilter(setType)(v as PettyCashType | typeof ALL)}>
                <SelectTrigger className="w-32" aria-label="Type">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All types</SelectItem>
                  <SelectItem value="ADD">Added</SelectItem>
                  <SelectItem value="DEDUCT">Deducted</SelectItem>
                </SelectContent>
              </Select>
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
      </ClinicalCard>

      {modal && (
        <ResidentPettyCashEntryModal
          residentId={residentId}
          open
          entry={modal.entry}
          onOpenChange={(open) => !open && setModal(null)}
        />
      )}
      {deleting && (
        <DeleteResidentPettyCashDialog residentId={residentId} entry={deleting} onClose={() => setDeleting(null)} />
      )}
    </>
  )
}
