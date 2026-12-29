import { useEffect, useRef, useState } from 'react'
import { Building2, ChevronDown, ChevronUp, LayoutGrid, Pencil } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import type { DepartmentBalanceGroup, PettyCashSummary } from '@/lib/types/pettyCash'
import { cn } from '@/lib/utils'
import { formatCurrencyINR } from '../constants'
import { percentOf } from './analytics/analyticsView'

interface DepartmentSidebarProps {
  /** The overall totals, for the "All Departments" card. */
  summary: PettyCashSummary | undefined
  /** The departments loaded so far (the list grows as it is scrolled). */
  departments: DepartmentBalanceGroup[]
  /** How many departments there are in all, loaded or not. */
  total?: number | undefined
  isLoading: boolean
  hasNextPage?: boolean
  isFetchingNextPage?: boolean
  /** The last request for more departments failed. */
  loadMoreFailed?: boolean
  onLoadMore?: () => void
  /** The department id, 'general', or null for all departments. */
  selected: string | null
  onSelect: (key: string | null, label?: string) => void
  /** A department opened from a link: its card is loaded, opened and scrolled to. */
  focus?: string | null
  /** Each department's spending limit, by id; null = no limit. Left out until known. */
  limits?: ReadonlyMap<string, number | null> | undefined
  /** Opens the department's spending limit; left out for people who may not change it. */
  onEditLimit?: ((department: { id: string; name: string }) => void) | undefined
}

/** A colour per department card, cycled by position. */
const ACCENTS = [
  { border: 'border-l-blue-500', chip: 'bg-blue-50 text-blue-600' },
  { border: 'border-l-emerald-500', chip: 'bg-emerald-50 text-emerald-600' },
  { border: 'border-l-orange-500', chip: 'bg-orange-50 text-orange-600' },
  { border: 'border-l-violet-500', chip: 'bg-violet-50 text-violet-600' },
  { border: 'border-l-rose-500', chip: 'bg-rose-50 text-rose-600' },
  { border: 'border-l-cyan-500', chip: 'bg-cyan-50 text-cyan-600' },
] as const

const Flow = ({ added, deducted }: { added: number; deducted: number }) => (
  <p className="text-[11px]">
    <span className="font-medium text-emerald-600">+{formatCurrencyINR(added)}</span>{' '}
    <span className="font-medium text-rose-600">−{formatCurrencyINR(deducted)}</span>
  </p>
)

const Breakdown = ({ group }: { group: DepartmentBalanceGroup }) => (
  <ul className="mt-3 space-y-3 border-t border-slate-100 pt-3">
    {group.categories.map((item) => {
      // Only shown once something is spent; spending with nothing added counts as all used.
      const used = item.totalAdded > 0 ? Math.min(100, percentOf(item.totalDeducted, item.totalAdded)) : 100
      return (
        <li key={item.category} className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden
                className={cn('h-2 w-2 shrink-0 rounded-full', item.totalDeducted > 0 ? 'bg-rose-500' : 'bg-slate-300')}
              />
              <span className="truncate text-sm text-slate-800">{item.category}</span>
            </div>
            <span
              className={cn('shrink-0 text-sm font-semibold', item.balance < 0 ? 'text-rose-700' : 'text-slate-900')}
            >
              {formatCurrencyINR(item.balance)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pl-4">
            <Flow added={item.totalAdded} deducted={item.totalDeducted} />
          </div>
          {item.totalDeducted > 0 && (
            <div className="flex items-center gap-2 pl-4">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-rose-100">
                <div className="h-full min-w-1 rounded-full bg-rose-500" style={{ width: `${used}%` }} />
              </div>
              <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600">
                {used}% used
              </span>
            </div>
          )}
        </li>
      )
    })}
  </ul>
)

/** "Balance by department": pick a department to filter the tables, or open it to see its categories. */
const DepartmentSidebar = ({
  summary,
  departments: groups,
  total,
  isLoading,
  hasNextPage = false,
  isFetchingNextPage = false,
  loadMoreFailed = false,
  onLoadMore,
  selected,
  onSelect,
  focus = null,
  limits,
  onEditLimit,
}: DepartmentSidebarProps) => {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const listRef = useRef<HTMLDivElement | null>(null)
  const focusRef = useRef<HTMLElement | null>(null)
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  // Browsers without IntersectionObserver get a button instead of loading on scroll.
  const canObserve = typeof IntersectionObserver !== 'undefined'

  // Lazy loading: when the end of the list scrolls into view (a little early), ask for the next page.
  // After each page the observer is set up again, so a page that did not fill the panel loads the next one too.
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!canObserve || !sentinel || !hasNextPage || isFetchingNextPage || loadMoreFailed || !onLoadMore) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoadMore()
      },
      { root: listRef.current, rootMargin: '0px 0px 160px 0px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [canObserve, hasNextPage, isFetchingNextPage, loadMoreFailed, onLoadMore, groups.length])

  const [focused, setFocused] = useState<string | null>(null)
  if (focus !== focused) {
    setFocused(focus)
    if (focus) setOpen((current) => new Set(current).add(focus))
  }
  const focusLoaded = !!focus && groups.some((group) => group.key === focus)
  useEffect(() => {
    if (focus && !focusLoaded && hasNextPage && !isFetchingNextPage && !loadMoreFailed) onLoadMore?.()
  }, [focus, focusLoaded, hasNextPage, isFetchingNextPage, loadMoreFailed, onLoadMore])
  useEffect(() => {
    if (focusLoaded) focusRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [focusLoaded])

  const setExpanded = (key: string, expanded: boolean) =>
    setOpen((current) => {
      const next = new Set(current)
      if (expanded) next.add(key)
      else next.delete(key)
      return next
    })

  const select = (key: string) => {
    // Picking the selected card again goes back to everything.
    if (selected === key) return onSelect(null)
    onSelect(key, groups.find((group) => group.key === key)?.label)
    setExpanded(key, true)
  }

  return (
    <aside aria-label="Balance by department" className="flex min-w-0 flex-col gap-3 xl:absolute xl:inset-0">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Balance by department</h2>
        {groups.length > 0 && (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            {total ?? groups.length} {(total ?? groups.length) === 1 ? 'department' : 'departments'}
          </span>
        )}
      </div>

      <button
        type="button"
        aria-pressed={selected === null}
        onClick={() => onSelect(null)}
        className={cn(
          'flex w-full items-center gap-3 rounded-xl border bg-white p-4 text-left shadow-2xs transition-colors hover:bg-slate-50',
          selected === null ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-slate-200',
        )}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <LayoutGrid className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">All Departments</span>
          <span className="block text-xs text-slate-500">View complete ledger</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-base font-bold text-slate-900">{formatCurrencyINR(summary?.balance)}</span>
          <Flow added={summary?.totalAdded ?? 0} deducted={summary?.totalDeducted ?? 0} />
        </span>
      </button>

      {/* The department list scrolls on its own (on wide screens the sidebar is as tall as the table card); the heading and "All Departments" stay put above it. */}
      <div
        ref={listRef}
        className="-mx-1 max-h-[70vh] min-h-0 space-y-3 overflow-y-auto px-1 pb-1 xl:max-h-none xl:flex-1"
      >
        {isLoading ? (
          <>
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
          </>
        ) : groups.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500">
            No entries yet. Add money to petty cash and each department's balance will show up here.
          </p>
        ) : (
          groups.map((group, index) => {
            const accent = ACCENTS[index % ACCENTS.length]!
            const isSelected = selected === group.key
            const expanded = open.has(group.key)
            // Money without a department (General) has no limit to set.
            const hasLimit = !!limits && group.key !== 'general'
            const limit = limits?.get(group.key) ?? null
            return (
              // The keyboard path is the card's button; the click here is the mouse shortcut for the whole card.
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
              <article
                key={group.key}
                ref={group.key === focus ? focusRef : undefined}
                title={isSelected ? 'Show all departments' : `Show only ${group.label}`}
                onClick={() => select(group.key)}
                className={cn(
                  'min-w-0 cursor-pointer rounded-xl border border-l-4 bg-white p-4 shadow-2xs transition-colors',
                  accent.border,
                  isSelected
                    ? 'border-y-indigo-500 border-r-indigo-500 shadow-md shadow-indigo-100'
                    : 'border-y-slate-200 border-r-slate-200',
                )}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`Filter by ${group.label}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      select(group.key)
                    }
                  }}
                  className="flex items-start gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', accent.chip)}>
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-slate-900">{group.label}</h3>
                    <p className="text-xs text-slate-500">
                      {group.categories.length} {group.categories.length === 1 ? 'category' : 'categories'}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={cn('text-base font-bold', group.balance < 0 ? 'text-rose-700' : 'text-slate-900')}>
                      {formatCurrencyINR(group.balance)}
                    </p>
                    <Flow added={group.totalAdded} deducted={group.totalDeducted} />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  {hasLimit ? (
                    <span className="flex min-w-0 items-center gap-1 text-[11px] text-slate-500">
                      <span className="truncate">
                        {limit === null ? (
                          'No spending limit'
                        ) : (
                          <>
                            Limit <span className="font-semibold text-slate-700">{formatCurrencyINR(limit)}</span> per
                            expense
                          </>
                        )}
                      </span>
                      {onEditLimit && (
                        <button
                          type="button"
                          aria-label={`Change spending limit of ${group.label}`}
                          title="Change spending limit"
                          onClick={(e) => {
                            e.stopPropagation()
                            onEditLimit({ id: group.key, name: group.label })
                          }}
                          className="shrink-0 rounded-md p-1 text-indigo-600 hover:bg-indigo-50"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={(e) => {
                      e.stopPropagation()
                      setExpanded(group.key, !expanded)
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                  >
                    {expanded ? 'Hide' : 'Breakdown'}
                    {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {expanded && <Breakdown group={group} />}
              </article>
            )
          })
        )}

        {/* The end of the list: reaching it loads the next departments. */}
        {isFetchingNextPage && (
          <div role="status" aria-label="Loading more departments" className="space-y-3">
            <Skeleton className="h-28 rounded-xl" />
          </div>
        )}
        {loadMoreFailed && (
          <p className="rounded-xl border border-dashed border-rose-200 bg-white px-4 py-3 text-center text-xs text-rose-600">
            Couldn't load more departments.{' '}
            <button type="button" onClick={onLoadMore} className="font-semibold underline">
              Try again
            </button>
          </p>
        )}
        {hasNextPage && !canObserve && !isFetchingNextPage && !loadMoreFailed && (
          <button
            type="button"
            onClick={onLoadMore}
            className="w-full rounded-xl border border-slate-200 bg-white py-2 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
          >
            Load more departments
          </button>
        )}
        <div ref={sentinelRef} aria-hidden className="h-px" />
      </div>
    </aside>
  )
}

export default DepartmentSidebar
