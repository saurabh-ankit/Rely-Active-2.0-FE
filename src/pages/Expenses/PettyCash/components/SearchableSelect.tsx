import { useState } from 'react'
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger,
} from '@/components/ui/combobox'
import { cn } from '@/lib/utils'
import { matchesSearch } from '../categoryGroups'

export interface SearchableOption {
  value: string
  /** What the list shows. */
  label: string
  /** What the closed field shows and the search matches, when it says more than `label`. */
  fullLabel?: string
}

export interface SearchableOptionGroup {
  key: string
  /** The heading; a group without one is listed bare. */
  label?: string
  items: SearchableOption[]
}

interface SearchableSelectProps {
  groups: SearchableOptionGroup[]
  value: string
  onValueChange: (value: string) => void
  placeholder: string
  /** Shown when `value` is no longer among the options. */
  fallbackLabel?: string | undefined
  searchPlaceholder?: string
  id?: string
  'aria-label'?: string
  className?: string
}

/** A dropdown with a search box on top: pick from the list, or type to narrow it. */
const SearchableSelect = ({
  groups,
  value,
  onValueChange,
  placeholder,
  fallbackLabel,
  searchPlaceholder = 'Search...',
  id,
  className,
  'aria-label': ariaLabel,
}: SearchableSelectProps) => {
  const [query, setQuery] = useState('')
  const selected = groups.flatMap((g) => g.items).find((o) => o.value === value) ?? null
  const text = selected ? (selected.fullLabel ?? selected.label) : fallbackLabel

  return (
    <Combobox
      items={groups}
      value={selected}
      onValueChange={(option: SearchableOption | null) => option && onValueChange(option.value)}
      inputValue={query}
      onInputValueChange={setQuery}
      onOpenChange={(open: boolean) => !open && setQuery('')}
      itemToStringLabel={(option: SearchableOption) => option.fullLabel ?? option.label}
      isItemEqualToValue={(a: SearchableOption, b: SearchableOption) => a.value === b.value}
      filter={(option: SearchableOption, search: string) =>
        matchesSearch(search, option.fullLabel ?? option.label, groupLabelOf(groups, option))
      }
      autoHighlight
    >
      <ComboboxTrigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-2xs transition-all outline-none select-none hover:bg-gray-50 focus-visible:border-[#005390] focus-visible:ring-2 focus-visible:ring-[#005390]/20 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-200',
          className,
        )}
      >
        <span className="truncate text-left">{text ?? placeholder}</span>
      </ComboboxTrigger>
      <ComboboxContent className="min-w-[max(14rem,var(--anchor-width))]">
        <ComboboxInput showTrigger={false} placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
        <ComboboxEmpty>No match found.</ComboboxEmpty>
        <ComboboxList>
          {(group: SearchableOptionGroup) => (
            <ComboboxGroup key={group.key} items={group.items}>
              {group.label && (
                <ComboboxLabel className="text-[11px] font-bold uppercase tracking-wider">{group.label}</ComboboxLabel>
              )}
              <ComboboxCollection>
                {(option: SearchableOption) => (
                  <ComboboxItem key={option.value} value={option} className="py-2 pl-3 text-xs font-semibold">
                    {option.label}
                  </ComboboxItem>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

const groupLabelOf = (groups: SearchableOptionGroup[], option: SearchableOption) =>
  groups.find((g) => g.items.some((o) => o.value === option.value))?.label

export default SearchableSelect
