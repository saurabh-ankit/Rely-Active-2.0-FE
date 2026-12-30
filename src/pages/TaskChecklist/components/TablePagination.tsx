import { ChevronLeft, ChevronRight } from 'lucide-react'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'
import { PAGE_SIZES, pageWindow } from './dashboardUtils'

const BTN =
  'inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40'

/** "Showing 1–20 of 47", rows per page, and numbered page buttons. Always visible, even for a single page. */
export function TablePagination({
  page,
  limit,
  total,
  totalPages,
  onPage,
  onLimit,
}: {
  page: number
  limit: number
  total: number
  totalPages: number
  onPage: (page: number) => void
  onLimit: (limit: number) => void
}) {
  const from = total === 0 ? 0 : (page - 1) * limit + 1
  const to = Math.min(page * limit, total)
  const last = Math.max(totalPages, 1)
  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-4">
        <span>
          Showing{' '}
          <strong className="font-semibold text-slate-900 tabular-nums">
            {from}–{to}
          </strong>{' '}
          of <strong className="font-semibold text-slate-900 tabular-nums">{total}</strong>
        </span>
        <label className="flex items-center gap-2">
          Rows per page
          <NativeSelect
            aria-label="Rows per page"
            value={String(limit)}
            onChange={(e) => onLimit(Number(e.target.value))}
            className="rounded-lg bg-slate-50 text-xs font-semibold"
          >
            {PAGE_SIZES.map((n) => (
              <NativeSelectOption key={n} value={String(n)}>
                {n}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      </div>
      <nav aria-label="Pagination" className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className={cn(BTN, 'border-slate-200 bg-white text-slate-700 hover:border-[#4F46E5] hover:text-[#4F46E5]')}
        >
          <ChevronLeft className="size-4" />
        </button>
        {pageWindow(page, last).map((p, i) =>
          p === null ? (
            <span key={`gap-${i}`} className="px-1 text-slate-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              aria-label={`Page ${p}`}
              aria-current={p === page ? 'page' : undefined}
              onClick={() => onPage(p)}
              className={cn(
                BTN,
                p === page
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-[#4F46E5] hover:text-[#4F46E5]',
              )}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= last}
          onClick={() => onPage(page + 1)}
          className={cn(BTN, 'border-slate-200 bg-white text-slate-700 hover:border-[#4F46E5] hover:text-[#4F46E5]')}
        >
          <ChevronRight className="size-4" />
        </button>
      </nav>
    </div>
  )
}
