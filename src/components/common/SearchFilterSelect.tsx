import { useState } from 'react'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/components/ui/combobox'
import { useDebounce } from '@/hooks/useDebounce'
import { cn } from '@/lib/utils'

interface FilterOption {
  id: string
  name: string
}

interface SearchFilterSelectProps {
  /** 'ALL' = no filter. */
  value: string
  onChange: (value: string) => void
  options: FilterOption[]
  /** Label of the no-filter choice, e.g. "All departments". */
  allLabel: string
  searchPlaceholder: string
  /** Extra classes for the button, to match the filters next to it. */
  className?: string
}

const ALL = 'ALL'
const MAX_SHOWN = 10

// Same look as the normal dropdowns (ui/select.tsx), so the filters in a row match.
const TRIGGER =
  'group flex h-9 w-auto max-w-56 cursor-pointer items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 shadow-2xs transition-all outline-none select-none hover:bg-gray-50 focus:border-[#005390] focus:ring-2 focus:ring-[#005390]/20 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-200 dark:hover:bg-slate-700/50 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-gray-400 [&>svg]:transition-transform [&>svg]:duration-200 hover:[&>svg]:text-gray-600 aria-expanded:[&>svg]:rotate-180 dark:[&>svg]:text-gray-500'
const CONTENT =
  'w-56 rounded-2xl border border-gray-100 bg-white p-1.5 text-gray-800 shadow-xl ring-1 ring-black/5 duration-150 outline-none dark:border-gray-800 dark:bg-slate-900 dark:text-gray-100 dark:ring-white/10 *:data-[slot=input-group]:m-0.5 *:data-[slot=input-group]:mb-1 *:data-[slot=input-group]:h-9 *:data-[slot=input-group]:border-gray-200 *:data-[slot=input-group]:bg-white dark:*:data-[slot=input-group]:border-gray-700 dark:*:data-[slot=input-group]:bg-slate-800'
const SEARCH_BOX =
  'rounded-xl has-[[data-slot=input-group-control]:focus-visible]:ring-2 has-[[data-slot=input-group-control]:focus-visible]:ring-[#005390]/20 [&_input]:text-xs'
const ITEM =
  'cursor-pointer justify-between gap-2 rounded-xl px-3 py-2 pr-8 text-xs font-semibold text-gray-700 transition-colors data-highlighted:bg-[#005390]/10 data-highlighted:text-[#005390] not-data-[variant=destructive]:data-highlighted:**:text-[#005390] data-[selected]:bg-[#005390]/10 data-[selected]:font-bold data-[selected]:text-[#005390] dark:text-gray-300 dark:data-highlighted:bg-[#005390]/20 dark:data-highlighted:text-blue-400 dark:not-data-[variant=destructive]:data-highlighted:**:text-blue-400 dark:data-[selected]:bg-[#005390]/20 dark:data-[selected]:text-blue-400 [&_svg]:size-3.5 [&_svg]:stroke-[2.5]'

/** A table filter with a search box: lists the first 10 options, typing (debounced) searches all of them. */
export function SearchFilterSelect({
  value,
  onChange,
  options,
  allLabel,
  searchPlaceholder,
  className,
}: SearchFilterSelectProps) {
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search.trim().toLowerCase(), 300)
  // An emptied box shows the first options again at once.
  const query = search.trim() ? debounced : ''

  const allOption: FilterOption = { id: ALL, name: allLabel }
  const selected = options.find((o) => o.id === value) ?? allOption
  const matches = query ? options.filter((o) => o.name.toLowerCase().includes(query)) : options
  let shown = matches.slice(0, MAX_SHOWN)
  // The current choice stays in the list even when it is not one of the first 10.
  if (!query && selected.id !== ALL && !shown.some((o) => o.id === selected.id)) {
    shown = [selected, ...shown.slice(0, MAX_SHOWN - 1)]
  }

  return (
    <Combobox
      items={query ? shown : [allOption, ...shown]}
      // Filtered above, after the debounce.
      filter={null}
      value={selected}
      onValueChange={(option: FilterOption | null) => onChange(option?.id ?? ALL)}
      inputValue={search}
      onInputValueChange={setSearch}
      onOpenChange={(open) => {
        if (!open) setSearch('')
      }}
      itemToStringLabel={(option: FilterOption) => option.name}
      isItemEqualToValue={(a: FilterOption, b: FilterOption) => a.id === b.id}
    >
      <ComboboxTrigger aria-label={`${allLabel}: ${selected.name}`} className={cn(TRIGGER, className)}>
        <span className="min-w-0 flex-1 truncate text-left">{selected.name}</span>
      </ComboboxTrigger>
      <ComboboxContent className={CONTENT}>
        <ComboboxInput placeholder={searchPlaceholder} showTrigger={false} className={SEARCH_BOX} />
        <ComboboxEmpty className="py-3 text-xs font-medium">No matches found</ComboboxEmpty>
        <ComboboxList className="max-h-[min(24.5rem,calc(var(--available-height)---spacing(24)))] space-y-0.5 p-0.5">
          {(option: FilterOption) => (
            <ComboboxItem key={option.id} value={option} className={ITEM}>
              {option.name}
            </ComboboxItem>
          )}
        </ComboboxList>
        {matches.length > shown.length && (
          <p className="border-t border-gray-100 mt-1 px-3 pt-2 pb-1 text-[11px] font-medium text-gray-500 dark:border-gray-800">
            Showing {shown.length} of {matches.length}. {query ? 'Keep typing.' : 'Search for more.'}
          </p>
        )}
      </ComboboxContent>
    </Combobox>
  )
}
