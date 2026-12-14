import { Building2, Check, CopyCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface RolePropertyPickerProps {
  properties: Array<{ id: string; property_name: string }>
  selected: string[]
  onChange: (locIds: string[]) => void
  /** Shown when the person has more than one role: give every role these properties. */
  onApplyToAllRoles?: (() => void) | undefined
  error?: string | undefined
  label?: string
}

/** "Properties for this role": the properties where one of a person's roles is held. */
export function RolePropertyPicker({
  properties,
  selected,
  onChange,
  onApplyToAllRoles,
  error,
  label = 'Properties for this role',
}: RolePropertyPickerProps) {
  const selectedSet = new Set(selected)
  const count = properties.filter((p) => selectedSet.has(p.id)).length
  const allSelected = properties.length > 0 && count === properties.length

  const toggle = (id: string) => onChange(selectedSet.has(id) ? selected.filter((x) => x !== id) : [...selected, id])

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
        <div className="flex flex-wrap gap-2">
          {properties.map((p) => {
            const on = selectedSet.has(p.id)
            return (
              <Button
                key={p.id}
                type="button"
                variant="ghost"
                onClick={() => toggle(p.id)}
                aria-pressed={on}
                className={`h-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  on
                    ? 'bg-[#005390] border-[#005390] text-white hover:bg-[#005390] hover:text-white'
                    : 'bg-white border-gray-200 text-gray-700 hover:border-[#005390] hover:bg-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                {p.property_name}
                {on && <Check className="w-3.5 h-3.5" />}
              </Button>
            )
          })}
        </div>
      )}
      {error && <p className="mt-1.5 text-xs font-semibold text-red-500">{error}</p>}
    </div>
  )
}
