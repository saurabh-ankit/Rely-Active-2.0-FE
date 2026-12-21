import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/hooks/useAuth'
import type { DepartmentItem } from '@/lib/types'
import { renderDepartmentOptions } from './DepartmentSelectOptions'

const triggerClass =
  'w-full rounded-xl border bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto disabled:bg-gray-100 disabled:text-gray-500'

/** A designation the person already holds; shown even when it was switched off since. */
export interface HeldDesignation {
  id: string
  name: string
  departmentId: string
}

interface DesignationSelectProps {
  id: string
  /** The role's department; its designations are offered. */
  department: DepartmentItem | undefined
  value: string
  onChange: (designationId: string) => void
  /** The designation the role has now (kept selectable even if switched off). */
  held?: HeldDesignation | null
  error?: string
}

/**
 * Designation (job title) of an Operational Staff or Admin role, from the department's designations.
 * Required. Designations are added only in Global Settings → Departments (by a Super Admin).
 */
export function DesignationSelect({ id, department, value, onChange, held, error }: DesignationSelectProps) {
  const { isSuperAdmin } = useAuth()

  const options = [...(department?.designations || [])]
  if (held && held.departmentId === department?.id && !options.some((o) => o.id === held.id)) {
    options.push({ id: held.id, name: `${held.name} (switched off)` })
  }
  const none = !!department && options.length === 0

  return (
    <div>
      <Label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-gray-700">
        Designation <span className="text-red-500 font-bold">*</span>
      </Label>
      <Select value={value || undefined} onValueChange={(val) => onChange(val || '')} disabled={!department || none}>
        <SelectTrigger id={id} className={`${triggerClass} ${error ? 'border-red-400' : 'border-gray-200'}`}>
          <SelectValue
            placeholder={
              !department ? 'Select a department first' : none ? 'No designations yet' : 'Select Designation'
            }
          />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.id} value={o.id} label={o.name}>
              {o.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {none && (
        <p className="mt-1 text-[11px] font-medium text-amber-600">
          {isSuperAdmin
            ? `${department!.name} has no designations yet. Add them in Global Settings → Departments.`
            : `${department!.name} has no designations yet. Ask a Super Admin to add them in Global Settings → Departments.`}
        </p>
      )}
      {error && <p className="mt-1 text-xs font-semibold text-red-500">{error}</p>}
    </div>
  )
}

interface AdminDepartmentDesignationProps {
  idPrefix: string
  /** All active departments (Medical included). */
  departments: DepartmentItem[]
  departmentId: string
  designationId: string
  onChange: (next: { departmentId: string; designationId: string }) => void
  held?: HeldDesignation | null
  error?: string
}

/**
 * An Admin role's Department and Designation. Admins have no workflow (their access comes from roles
 * and permissions), so any department can be chosen, Medical included (e.g. Nursing Manager); the
 * department is the designation's, and only the designation is saved.
 */
export function AdminDepartmentDesignationFields({
  idPrefix,
  departments,
  departmentId,
  designationId,
  onChange,
  held,
  error,
}: AdminDepartmentDesignationProps) {
  const active = departments.filter((d) => d.isActive !== false)
  const department = active.find((d) => d.id === departmentId)
  return (
    <>
      <div>
        <Label htmlFor={`${idPrefix}-dept`} className="block text-xs font-semibold text-gray-700 mb-1.5">
          Department <span className="text-red-500 font-bold">*</span>
        </Label>
        <Select
          value={departmentId || undefined}
          onValueChange={(val) => onChange({ departmentId: val || '', designationId: '' })}
        >
          <SelectTrigger id={`${idPrefix}-dept`} className={`${triggerClass} border-gray-200`}>
            <SelectValue placeholder="Select Department" />
          </SelectTrigger>
          <SelectContent>{renderDepartmentOptions({ departments: active })}</SelectContent>
        </Select>
        <p className="mt-1 text-[11px] font-medium text-gray-500">Any department; Admins get no workflow from it.</p>
      </div>
      <DesignationSelect
        id={`${idPrefix}-designation`}
        department={department}
        value={designationId}
        onChange={(id) => onChange({ departmentId, designationId: id })}
        held={held}
        error={error}
      />
    </>
  )
}
