import { useRef, useState } from 'react'
import { Building2, Check, ChevronDown, CopyCheck, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ReportsToApplyAll, ReportsToSelect, type ReportsToConfig } from './AdminReportsToSection'

interface RolePropertyPickerProps {
  properties: Array<{ id: string; property_name: string }>
  selected: string[]
  onChange: (locIds: string[]) => void
  /** Shown when the person has more than one role: give every role these properties. */
  onApplyToAllRoles?: (() => void) | undefined
  error?: string | undefined
  label?: string
  /** The role's Reports to: chosen beside each selected property. */
  reportsTo?: ReportsToConfig | undefined
}

/**
 * "Properties for this role": the properties where one of a person's roles is held, picked from a
 * searchable list. The chosen ones are listed below, each with who the role reports to there.
 */
export function RolePropertyPicker({
  properties,
  selected,
  onChange,
  onApplyToAllRoles,
  error,
  label = 'Properties for this role',
  reportsTo,
}: RolePropertyPickerProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const selectedSet = new Set(selected)
  const chosen = properties.filter((p) => selectedSet.has(p.id))
  const count = chosen.length
  const allSelected = properties.length > 0 && count === properties.length
  const term = search.trim().toLowerCase()
  const matches = term ? properties.filter((p) => p.property_name.toLowerCase().includes(term)) : properties

  const toggle = (id: string) => onChange(selectedSet.has(id) ? selected.filter((x) => x !== id) : [...selected, id])
  const remove = (id: string) => onChange(selected.filter((x) => x !== id))

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="text-xs font-semibold text-gray-700">
          {label} <span className="text-red-500 font-bold">*</span>
        </span>
        {properties.length > 0 && (
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-gray-500">
              {count} of {properties.length} selected
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange(allSelected ? [] : properties.map((p) => p.id))}
              className="h-7 rounded-lg px-2.5 text-[11px] font-semibold text-[#005390]"
            >
              {allSelected ? 'Unselect all' : 'Select all'}
            </Button>
            {onApplyToAllRoles && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onApplyToAllRoles}
                disabled={count === 0}
                title="Give every role of this person exactly these properties"
                className="h-7 rounded-lg px-2.5 text-[11px] font-semibold text-[#005390]"
              >
                <CopyCheck className="w-3.5 h-3.5 mr-1" />
                Use these for all roles
              </Button>
            )}
          </span>
        )}
      </div>

      {properties.length === 0 ? (
        <p className="rounded-xl bg-gray-50/60 p-3 text-center text-xs text-gray-400">No properties created yet.</p>
      ) : (
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next)
            if (!next) setSearch('')
          }}
        >
          <PopoverTrigger
            type="button"
            className={`flex w-full items-center gap-2 rounded-xl border bg-white py-2.5 px-3.5 text-left text-xs font-medium shadow-2xs transition-colors hover:border-[#005390] ${
              error ? 'border-red-300' : 'border-gray-200'
            }`}
          >
            <Search className="w-3.5 h-3.5 text-gray-400" />
            <span className={count ? 'text-gray-900' : 'text-gray-400'}>
              {count === 0
                ? 'Search and select properties…'
                : count === 1
                  ? `${chosen[0]?.property_name} · add more`
                  : `${count} properties selected · add or remove`}
            </span>
            <ChevronDown className="ml-auto w-4 h-4 text-gray-400" />
          </PopoverTrigger>
          <PopoverContent
            side="bottom"
            align="start"
            initialFocus={searchRef}
            className="w-(--anchor-width) min-w-72 gap-0 p-0 rounded-xl border border-gray-200 bg-white shadow-xl"
          >
            <div className="border-b border-gray-100 p-2">
              <Input
                ref={searchRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search properties…"
                aria-label="Search properties"
                className="h-8 rounded-lg text-xs"
              />
            </div>
            <div role="listbox" aria-multiselectable="true" className="max-h-64 overflow-y-auto p-1">
              {matches.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-gray-400">No property matches “{search}”.</p>
              ) : (
                matches.map((p) => {
                  const on = selectedSet.has(p.id)
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="option"
                      aria-selected={on}
                      onClick={() => toggle(p.id)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-gray-800 hover:bg-gray-50"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          on ? 'border-[#005390] bg-[#005390] text-white' : 'border-gray-300 bg-white'
                        }`}
                      >
                        {on && <Check className="h-3 w-3" />}
                      </span>
                      <Building2 className="h-3.5 w-3.5 text-gray-400" />
                      {p.property_name}
                    </button>
                  )
                })
              )}
            </div>
          </PopoverContent>
        </Popover>
      )}

      {count > 0 &&
        (reportsTo ? (
          <div className="mt-3 overflow-hidden rounded-xl border border-gray-200">
            <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_2rem] gap-3 bg-gray-50 px-3.5 py-2 text-[11px] font-semibold text-gray-500">
              <span>Property</span>
              <span>{reportsTo.label || 'Reports to'}</span>
              <span />
            </div>
            <ul className="divide-y divide-gray-100">
              {chosen.map((p) => (
                <li
                  key={p.id}
                  className="grid grid-cols-[minmax(0,1fr)_2rem] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_2rem] items-center gap-x-3 gap-y-2 px-3.5 py-2.5"
                >
                  <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-gray-800">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-[#005390]" />
                    <span className="truncate">{p.property_name}</span>
                  </span>
                  <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
                    <ReportsToSelect
                      locId={p.id}
                      config={reportsTo}
                      ariaLabel={`${reportsTo.label || 'Reports to'} at ${p.property_name}`}
                    />
                  </div>
                  <RemoveButton name={p.property_name} onClick={() => remove(p.id)} />
                </li>
              ))}
            </ul>
            {count > 1 && (
              <ReportsToApplyAll
                locIds={chosen.map((p) => p.id)}
                config={reportsTo}
                className="border-t border-gray-100 bg-gray-50/60 px-3.5 py-2"
              />
            )}
          </div>
        ) : (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {chosen.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#005390]/20 bg-[#005390]/5 py-1 pl-3 pr-1 text-xs font-semibold text-[#005390]"
              >
                <Building2 className="h-3.5 w-3.5" />
                {p.property_name}
                <RemoveButton name={p.property_name} onClick={() => remove(p.id)} />
              </span>
            ))}
          </div>
        ))}
      {error && <p className="mt-1.5 text-xs font-semibold text-red-500">{error}</p>}
    </div>
  )
}

function RemoveButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      aria-label={`Remove ${name}`}
      title={`Remove ${name}`}
      className="h-6 w-6 rounded-lg p-0 text-gray-400 hover:bg-red-50 hover:text-red-500"
    >
      <X className="h-3.5 w-3.5" />
    </Button>
  )
}
