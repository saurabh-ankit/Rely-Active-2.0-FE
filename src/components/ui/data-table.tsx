import { useState } from 'react'
import type {
  ColumnDef,
  ColumnFiltersState,
  SortingState,
  VisibilityState,
  PaginationState,
  OnChangeFn,
} from '@tanstack/react-table'
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { AlertTriangle, Inbox, RotateCcw, Search, SearchX } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/common/EmptyState'
import { Input } from '@/components/ui/input'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import { TableSkeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type DataTableProps<TData, TValue> = {
  columns: ColumnDef<TData, TValue>[]
  data: TData[]
  filterKey?: string
  isLoading?: boolean
  error?: string
  onRetry?: () => void
  pageSize?: number
  searchValue?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  filterActions?: React.ReactNode
  pagination?: PaginationState
  onPaginationChange?: OnChangeFn<PaginationState>
  rowCount?: number
  manualPagination?: boolean
  sorting?: SortingState
  onSortingChange?: OnChangeFn<SortingState>
  manualSorting?: boolean
  getRowId?: (row: TData) => string
  pageCount?: number
  pageIndex?: number
  onPageChange?: (pageIndex: number) => void
  totalCount?: number
  hidePagination?: boolean
  onRowClick?: (row: TData) => void
}

export function DataTable<TData, TValue>({
  columns,
  data,
  filterKey,
  isLoading,
  error,
  onRetry,
  pageSize = 10,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search records…',
  filterActions,
  pagination,
  onPaginationChange,
  rowCount,
  manualPagination = false,
  sorting: controlledSorting,
  onSortingChange,
  manualSorting = false,
  getRowId,
  pageCount: customPageCount,
  pageIndex: customPageIndex,
  onPageChange,
  totalCount,
  hidePagination = false,
  onRowClick,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [filters, setFilters] = useState<ColumnFiltersState>([])
  const [visibility, setVisibility] = useState<VisibilityState>({})
  const [selection, setSelection] = useState({})

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting: controlledSorting ?? sorting,
      columnFilters: filters,
      columnVisibility: visibility,
      rowSelection: selection,
      ...(pagination
        ? { pagination }
        : manualPagination && customPageIndex !== undefined
          ? { pagination: { pageIndex: customPageIndex, pageSize } }
          : {}),
    },
    manualPagination,
    manualSorting,
    rowCount: rowCount ?? (totalCount !== undefined ? totalCount : undefined),
    pageCount: manualPagination && customPageCount !== undefined ? customPageCount : undefined,
    getRowId,
    ...(onPaginationChange ? { onPaginationChange } : {}),
    initialState: {
      pagination: {
        pageSize: pageSize,
      },
    },
    onSortingChange: onSortingChange ?? setSorting,
    onColumnFiltersChange: setFilters,
    onColumnVisibilityChange: setVisibility,
    onRowSelectionChange: setSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })

  const selectedCount = table.getFilteredSelectedRowModel().rows.length
  const pageCount = manualPagination && customPageCount !== undefined ? customPageCount : table.getPageCount()
  const currentPage =
    manualPagination && customPageIndex !== undefined ? customPageIndex : table.getState().pagination.pageIndex
  const totalRows =
    totalCount !== undefined
      ? totalCount
      : manualPagination
        ? (rowCount ?? data.length)
        : table.getFilteredRowModel().rows.length

  const useExternalPageChange = Boolean(manualPagination && onPageChange)
  const canPreviousPage = useExternalPageChange ? currentPage > 0 : table.getCanPreviousPage()
  const canNextPage = useExternalPageChange ? currentPage < pageCount - 1 && pageCount > 0 : table.getCanNextPage()

  const goToPage = (idx: number) => {
    if (useExternalPageChange && onPageChange) {
      onPageChange(idx)
    } else {
      table.setPageIndex(idx)
    }
  }

  const showSearchBar = onSearchChange !== undefined || filterKey !== undefined

  return (
    <div className="flex flex-col gap-4">
      {/* Top Search Bar & Filters */}
      {(showSearchBar || filterActions) && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-gray-100 dark:border-gray-800 p-3.5 rounded-2xl shadow-2xs">
          {showSearchBar ? (
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
              <Input
                type="text"
                className="pl-9 pr-4 py-2 h-9 w-full rounded-xl text-xs bg-white dark:bg-slate-900 border border-gray-200 dark:border-gray-700 shadow-2xs focus:ring-2 focus:ring-[#005390]/20"
                placeholder={searchPlaceholder}
                value={
                  onSearchChange !== undefined
                    ? (searchValue ?? '')
                    : ((table.getColumn(filterKey!)?.getFilterValue() as string) ?? '')
                }
                onChange={(event) => {
                  if (onSearchChange) {
                    onSearchChange(event.target.value)
                  } else if (filterKey) {
                    table.getColumn(filterKey)?.setFilterValue(event.target.value)
                  }
                }}
              />
            </div>
          ) : (
            <div />
          )}
          {filterActions && <div className="flex items-center gap-2 flex-wrap">{filterActions}</div>}
        </div>
      )}

      {isLoading ? (
        <div aria-label="Loading table">
          <TableSkeleton rows={Math.min(pageSize, 8)} columns={Math.min(Math.max(columns.length, 3), 7)} />
        </div>
      ) : error ? (
        <EmptyState
          icon={AlertTriangle}
          tone="danger"
          title="Unable to load data"
          description={error}
          action={onRetry ? { label: 'Retry', onClick: onRetry, icon: RotateCcw } : undefined}
        />
      ) : (
        <>
          {/* Main Table Container (Assist Styling) */}
          <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xs dark:border-gray-800 dark:bg-slate-900">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-gray-50/90 text-gray-700 font-semibold border-b border-gray-200 dark:bg-gray-800/80 dark:border-gray-800 dark:text-gray-200 uppercase text-[10px] tracking-wider">
                  {table.getHeaderGroups().map((group) => (
                    <TableRow
                      key={group.id}
                      className="hover:bg-transparent border-b border-gray-200 dark:border-gray-800"
                    >
                      {group.headers.map((header) => (
                        <TableHead
                          key={header.id}
                          className="py-3.5 px-4 text-xs font-bold text-gray-700 dark:text-gray-200"
                        >
                          {header.isPlaceholder
                            ? null
                            : flexRender(header.column.columnDef.header, header.getContext())}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody className="divide-y divide-gray-100 dark:divide-gray-800/60 font-medium">
                  {table.getRowModel().rows.length ? (
                    table.getRowModel().rows.map((row, rowIndex) => (
                      <TableRow
                        key={row.id}
                        data-state={row.getIsSelected() && 'selected'}
                        onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                        // Staggered enter on mount only: refetches keep the same row keys, so they don't replay.
                        // fill-mode-backwards leaves no transform behind once the animation ends.
                        style={{ animationDelay: `${Math.min(rowIndex, 12) * 30}ms` }}
                        className={`animate-in fade-in slide-in-from-bottom-1 duration-300 fill-mode-backwards motion-reduce:animate-none hover:bg-blue-50/30 dark:hover:bg-gray-800/40 transition-colors border-b border-gray-100 dark:border-gray-800/60 ${
                          onRowClick ? 'cursor-pointer group' : ''
                        }`}
                      >
                        {row.getVisibleCells().map((cell) => {
                          const isActionsCol = cell.column.id === 'actions' || cell.column.id === 'select'
                          return (
                            <TableCell
                              key={cell.id}
                              className="py-3.5 px-4 text-xs text-gray-700 dark:text-gray-300"
                              onClick={isActionsCol ? (e) => e.stopPropagation() : undefined}
                            >
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </TableCell>
                          )
                        })}
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="p-0">
                        {/* Only suggest changing the search when one is actually narrowing the list */}
                        {searchValue || filters.length > 0 ? (
                          <EmptyState
                            icon={SearchX}
                            title="No records found"
                            description="Try adjusting your search or filter terms."
                          />
                        ) : (
                          <EmptyState
                            icon={Inbox}
                            title="No records found"
                            description="There's nothing to show here yet."
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Pagination Footer */}
          {!hidePagination && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-2 px-1">
              <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 font-medium">
                {selectedCount > 0 && (
                  <span className="rounded-full bg-[#005390]/10 px-2.5 py-0.5 font-semibold text-[#005390] dark:text-sky-300">
                    {selectedCount} selected
                  </span>
                )}
                <span>
                  Total <span className="font-bold text-gray-900 dark:text-white">{totalRows}</span> records
                </span>
                <span>
                  • Page <span className="font-bold text-gray-900 dark:text-white">{currentPage + 1}</span> of{' '}
                  <span className="font-bold text-gray-900 dark:text-white">{Math.max(1, pageCount)}</span>
                </span>
              </div>

              <Pagination className="w-auto mx-0">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      aria-disabled={!canPreviousPage}
                      onClick={(e) => {
                        e.preventDefault()
                        if (!canPreviousPage) return
                        if (useExternalPageChange && onPageChange) {
                          onPageChange(currentPage - 1)
                        } else {
                          table.previousPage()
                        }
                      }}
                      className={
                        !canPreviousPage
                          ? 'pointer-events-none opacity-50 bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-800 dark:text-gray-500'
                          : 'cursor-pointer bg-white text-gray-700 hover:bg-gray-50 border-gray-200 dark:bg-gray-800 dark:text-gray-200'
                      }
                    />
                  </PaginationItem>

                  {Array.from({ length: Math.max(1, pageCount) }).map((_, idx) => {
                    const totalP = Math.max(1, pageCount)
                    if (idx === 0 || idx === totalP - 1 || (idx >= currentPage - 1 && idx <= currentPage + 1)) {
                      return (
                        <PaginationItem key={idx}>
                          <PaginationLink
                            href="#"
                            isActive={idx === currentPage}
                            onClick={(e) => {
                              e.preventDefault()
                              goToPage(idx)
                            }}
                            className="cursor-pointer text-xs h-8 w-8 rounded-xl font-bold"
                          >
                            {idx + 1}
                          </PaginationLink>
                        </PaginationItem>
                      )
                    } else if ((idx === 1 && currentPage > 2) || (idx === totalP - 2 && currentPage < totalP - 3)) {
                      return (
                        <PaginationItem key={idx}>
                          <PaginationEllipsis />
                        </PaginationItem>
                      )
                    }
                    return null
                  })}

                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      aria-disabled={!canNextPage}
                      onClick={(e) => {
                        e.preventDefault()
                        if (!canNextPage) return
                        if (useExternalPageChange && onPageChange) {
                          onPageChange(currentPage + 1)
                        } else {
                          table.nextPage()
                        }
                      }}
                      className={
                        !canNextPage
                          ? 'pointer-events-none opacity-50 bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-800 dark:text-gray-500'
                          : 'cursor-pointer bg-white text-gray-700 hover:bg-gray-50 border-gray-200 dark:bg-gray-800 dark:text-gray-200'
                      }
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function selectionColumn<T>(): ColumnDef<T> {
  return {
    id: 'select',
    header: ({ table }) => (
      <Checkbox
        aria-label="Select all"
        checked={table.getIsAllPageRowsSelected()}
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(Boolean(value))}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label="Select row"
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(Boolean(value))}
      />
    ),
    enableSorting: false,
    enableHiding: false,
  }
}
