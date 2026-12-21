import { SelectGroup, SelectItem, SelectLabel, SelectSeparator } from '@/components/ui/select'
import type { DepartmentItem } from '@/lib/types'
import { sortDepartmentsForSelect } from './additionalRoles'

interface DepartmentSelectOptionsProps {
  departments: DepartmentItem[]
  /** Why a department can't be chosen ('' = it can). */
  blockReason?: (dept: DepartmentItem) => string
}

/**
 * The items of a department dropdown: standard departments, then custom ones (made in Global
 * Settings → Departments), each by its own name.
 * Called as a function, not rendered as a component: the Select reads its items' labels from its
 * children, so the items must be in the tree it is given.
 */
export function renderDepartmentOptions({ departments, blockReason }: DepartmentSelectOptionsProps) {
  const sorted = sortDepartmentsForSelect(departments)
  const standard = sorted.filter((d) => !d.isCustom)
  const custom = sorted.filter((d) => d.isCustom)
  const item = (d: DepartmentItem) => {
    const reason = blockReason?.(d) || ''
    return (
      <SelectItem key={d.id} value={d.id} disabled={!!reason} label={d.name}>
        {reason ? `${d.name} — ${reason}` : d.name}
      </SelectItem>
    )
  }
  if (custom.length === 0) return standard.map(item)
  return (
    <>
      <SelectGroup>
        <SelectLabel>Standard departments</SelectLabel>
        {standard.map(item)}
      </SelectGroup>
      {custom.length > 0 && (
        <>
          <SelectSeparator />
          <SelectGroup>
            <SelectLabel>Custom departments</SelectLabel>
            {custom.map(item)}
          </SelectGroup>
        </>
      )}
    </>
  )
}
