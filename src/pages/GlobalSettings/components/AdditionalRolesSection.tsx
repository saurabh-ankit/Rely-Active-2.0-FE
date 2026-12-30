import type { ReactNode } from 'react'
import { Plus, ShieldCheck, Stethoscope, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { DepartmentItem } from '@/lib/types'
import {
  type ExtraRoleCode,
  type ExtraRoleDraft,
  departmentBlockReason,
  extraRoleChoicesFor,
  isAdminOnlyDepartment,
  isMedical,
  newExtraRoleDraft,
} from './additionalRoles'
import { renderDepartmentOptions } from './DepartmentSelectOptions'
import { AdminDepartmentDesignationFields, DesignationSelect } from './DesignationFields'
import { RolePropertyPicker } from './RolePropertyPicker'
import { OutsourcedFields } from './OutsourcedFields'
import { canBeOutsourced } from './outsourcedForm'
import type { ReportsToConfig } from './AdminReportsToSection'

/**
 * An employee's extra roles, on top of the role chosen above. Operational Staff can hold several
 * roles, one per workflow (each in its own department, standard or custom), each at its own properties and with a
 * designation of that department (e.g. Driver). An Admin role has a department (any, Medical too) and a
 * designation. A Doctor or Nurse can instead add Admin, at any properties (the same
 * ones as their medical role too), and an Admin can add a Doctor or Nurse role.
 */

interface AdditionalRolesSectionProps {
  drafts: ExtraRoleDraft[]
  onChange: (next: ExtraRoleDraft[]) => void
  departments: DepartmentItem[]
  primaryRoleCode: string
  primaryDepartmentId: string
  properties: Array<{ id: string; property_name: string }>
  /** False on property-scoped screens: every role then works at the property being managed. */
  showProperties: boolean
  /** Properties a new role starts with (the ones chosen for the role above). */
  defaultLocIds: string[]
  errors: Record<string, string>
  /** Give every role (the one above and these) exactly these properties. */
  onApplyToAllRoles?: (locIds: string[]) => void
  /** Doctor-only fields (specializations, consultant fee), shown in a Doctor role's card. */
  doctorDetails?: ReactNode
  /** Departments of the person's roles not shown here (held at other properties). */
  otherDepartmentIds?: string[]
  /** A staff or medical role's Reports to pickers (per property), shown in its card when properties aren't picked here. */
  renderReportsTo?: (draft: ExtraRoleDraft) => ReactNode
  /** A role's Reports to, chosen beside each of its properties. */
  reportsToFor?: (draft: ExtraRoleDraft) => ReportsToConfig | undefined
}

const isInhouse = (jc: { code?: string | null; name: string }) =>
  (jc.code || '').toUpperCase() === 'MED_INHOUSE' || jc.name.toLowerCase().includes('inhouse')
const isVisiting = (jc: { code?: string | null; name: string }) =>
  (jc.code || '').toUpperCase() === 'MED_VISITING' || jc.name.toLowerCase().includes('visiting')

const triggerClass =
  'w-full rounded-xl border bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto disabled:bg-gray-100 disabled:text-gray-500'

export function AdditionalRolesSection({
  drafts,
  onChange,
  departments,
  primaryRoleCode,
  primaryDepartmentId,
  properties,
  showProperties,
  defaultLocIds,
  errors,
  onApplyToAllRoles,
  doctorDetails,
  otherDepartmentIds = [],
  renderReportsTo,
  reportsToFor,
}: AdditionalRolesSectionProps) {
  const operationalDepartments = departments.filter(
    (d) => !isMedical(d) && !isAdminOnlyDepartment(d) && d.isActive !== false,
  )

  const update = (key: string, patch: Partial<ExtraRoleDraft>) =>
    onChange(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)))

  const choices = extraRoleChoicesFor(primaryRoleCode)
  const canAddEmployee = choices.includes('EMPLOYEE')
  // Admin roles can be added again and again (each at its own properties).
  const canAddAdmin = choices.includes('ADMIN')
  // One Doctor or Nurse role at most.
  const canAddMedical =
    choices.includes('DOCTOR') && !drafts.some((d) => d.roleCode === 'DOCTOR' || d.roleCode === 'NURSE')

  const medDepartment = departments.find((d) => isMedical(d))
  const medCategories = medDepartment?.jobCategories || []
  const inhouseId = medCategories.find(isInhouse)?.id || ''
  const categoriesFor = (code: ExtraRoleCode) =>
    medCategories.filter((jc) => isInhouse(jc) || (code === 'DOCTOR' && isVisiting(jc)))

  const addRole = (code: ExtraRoleCode) =>
    onChange([
      ...drafts,
      code === 'ADMIN'
        ? newExtraRoleDraft({ roleCode: 'ADMIN', locIds: [] })
        : code === 'DOCTOR'
          ? newExtraRoleDraft({
              roleCode: 'DOCTOR',
              departmentId: medDepartment?.id || '',
              jobCategoryId: inhouseId,
              locIds: [],
            })
          : newExtraRoleDraft({ roleCode: 'EMPLOYEE', locIds: [...defaultLocIds] }),
    ])

  return (
    // Part of the "Role & Operational Department" card: the person's other roles, under the main one.
    <section aria-label="Additional roles" className="border-t border-gray-100 pt-4 space-y-4">
      {errors[''] && <p className="text-xs font-semibold text-red-500">{errors['']}</p>}
      <div className="space-y-4">
        {drafts.map((draft, i) => {
          const otherDeptIds = [
            primaryDepartmentId,
            ...drafts.filter((d) => d.key !== draft.key && d.roleCode !== 'ADMIN').map((d) => d.departmentId),
            ...otherDepartmentIds,
          ].filter(Boolean)
          const dept = departments.find((d) => d.id === draft.departmentId)
          const jobCategories = dept?.jobCategories || []
          const error = errors[draft.key]
          if (draft.roleCode === 'DOCTOR' || draft.roleCode === 'NURSE') {
            const cats = categoriesFor(draft.roleCode)
            return (
              <div
                key={draft.key}
                className={`rounded-2xl border p-4 space-y-4 ${error ? 'border-red-300 bg-red-50/30' : 'border-gray-200 bg-white'}`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
                    <Stethoscope className="w-4 h-4 text-[#005390]" />
                    Medical role
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onChange(drafts.filter((d) => d.key !== draft.key))}
                    className="h-8 rounded-lg text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1" />
                    Remove
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label htmlFor={`${draft.key}-role`} className="block text-xs font-semibold text-gray-700 mb-1.5">
                      System Role <span className="text-red-500 font-bold">*</span>
                    </Label>
                    <Select
                      value={draft.roleCode}
                      onValueChange={(val) =>
                        // A Nurse is always Inhouse; a Doctor starts as Inhouse.
                        update(draft.key, {
                          roleCode: val === 'NURSE' ? 'NURSE' : 'DOCTOR',
                          departmentId: medDepartment?.id || '',
                          jobCategoryId: inhouseId,
                        })
                      }
                    >
                      <SelectTrigger id={`${draft.key}-role`} className={`${triggerClass} border-gray-200`}>
                        <SelectValue placeholder="Select Role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DOCTOR">Doctor (DOCTOR)</SelectItem>
                        <SelectItem value="NURSE">Nurse (NURSE)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-gray-700 mb-1.5">Department</span>
                    <p className={`${triggerClass} border-gray-200 bg-gray-100 text-gray-500`}>
                      {medDepartment ? `${medDepartment.name} (${medDepartment.code})` : 'Medical'}
                    </p>
                  </div>
                  <div>
                    <Label htmlFor={`${draft.key}-jc`} className="block text-xs font-semibold text-gray-700 mb-1.5">
                      Job Category <span className="text-red-500 font-bold">*</span>
                    </Label>
                    <Select
                      value={draft.jobCategoryId || undefined}
                      onValueChange={(val) => update(draft.key, { jobCategoryId: val || inhouseId })}
                      disabled={draft.roleCode === 'NURSE' || cats.length <= 1}
                    >
                      <SelectTrigger id={`${draft.key}-jc`} className={`${triggerClass} border-gray-200`}>
                        <SelectValue placeholder="Select Job Category" />
                      </SelectTrigger>
                      <SelectContent>
                        {cats.map((jc) => (
                          <SelectItem key={jc.id} value={jc.id}>
                            {jc.name} ({jc.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {draft.roleCode === 'DOCTOR' && doctorDetails}
                {showProperties && (
                  <RolePropertyPicker
                    properties={properties}
                    selected={draft.locIds}
                    onChange={(locIds) => update(draft.key, { locIds })}
                    onApplyToAllRoles={onApplyToAllRoles ? () => onApplyToAllRoles(draft.locIds) : undefined}
                    reportsTo={reportsToFor?.(draft)}
                  />
                )}
                {!showProperties && renderReportsTo?.(draft)}
                {error && <p className="text-xs font-semibold text-red-500">{error}</p>}
              </div>
            )
          }
          if (draft.roleCode === 'ADMIN') {
            return (
              <div
                key={draft.key}
                className={`rounded-2xl border p-4 space-y-4 ${error ? 'border-red-300 bg-red-50/30' : 'border-gray-200 bg-white'}`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-gray-700">
                    <ShieldCheck className="w-4 h-4 text-[#005390]" />
                    Role {i + 2} <span className="font-medium text-gray-500">· Admin (ADMIN)</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onChange(drafts.filter((d) => d.key !== draft.key))}
                    className="h-8 rounded-lg text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1" />
                    Remove
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <AdminDepartmentDesignationFields
                    idPrefix={`${draft.key}-admin`}
                    departments={departments}
                    departmentId={draft.adminDepartmentId}
                    designationId={draft.designationId}
                    held={draft.heldDesignation}
                    onChange={(next) =>
                      update(draft.key, { adminDepartmentId: next.departmentId, designationId: next.designationId })
                    }
                  />
                </div>
                {showProperties ? (
                  // A property can be in one Admin role only, so no "use for all roles" here.
                  <RolePropertyPicker
                    label="Properties they administer in this role"
                    properties={properties}
                    selected={draft.locIds}
                    onChange={(locIds) => update(draft.key, { locIds })}
                    reportsTo={reportsToFor?.(draft)}
                  />
                ) : (
                  <p className="text-xs text-gray-500">Admin at this property.</p>
                )}
                {error && <p className="text-xs font-semibold text-red-500">{error}</p>}
              </div>
            )
          }
          return (
            <div
              key={draft.key}
              className={`rounded-2xl border p-4 space-y-4 ${error ? 'border-red-300 bg-red-50/30' : 'border-gray-200 bg-white'}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-700">
                  Role {i + 2} <span className="font-medium text-gray-500">· Operational Staff (EMPLOYEE)</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChange(drafts.filter((d) => d.key !== draft.key))}
                  className="h-8 rounded-lg text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  Remove
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor={`${draft.key}-dept`} className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Department <span className="text-red-500 font-bold">*</span>
                  </Label>
                  <Select
                    value={draft.departmentId || undefined}
                    onValueChange={(val) => {
                      const next = departments.find((d) => d.id === val)
                      const cats = next?.jobCategories || []
                      const titles = next?.designations || []
                      update(draft.key, {
                        departmentId: val || '',
                        jobCategoryId: cats.length === 1 ? cats[0]!.id : '',
                        departmentLabel: '',
                        // A designation belongs to its department.
                        designationId: titles.length === 1 ? titles[0]!.id : '',
                      })
                    }}
                  >
                    <SelectTrigger id={`${draft.key}-dept`} className={`${triggerClass} border-gray-200`}>
                      <SelectValue placeholder="Select Department" />
                    </SelectTrigger>
                    <SelectContent>
                      {renderDepartmentOptions({
                        departments: operationalDepartments,
                        blockReason: (d) => departmentBlockReason(d, otherDeptIds, departments),
                      })}
                    </SelectContent>
                  </Select>
                  <p className="mt-1 text-[11px] font-medium text-gray-500">
                    Its workflow decides what they get in the staff app. One role per workflow.
                  </p>
                </div>

                <DesignationSelect
                  id={`${draft.key}-designation`}
                  department={dept}
                  value={draft.designationId}
                  held={draft.heldDesignation}
                  onChange={(designationId) => update(draft.key, { designationId })}
                />

                <div>
                  <Label htmlFor={`${draft.key}-jc`} className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Job Category <span className="text-red-500 font-bold">*</span>
                  </Label>
                  <Select
                    value={draft.jobCategoryId || undefined}
                    onValueChange={(val) => update(draft.key, { jobCategoryId: val || '' })}
                    disabled={jobCategories.length === 0}
                  >
                    <SelectTrigger id={`${draft.key}-jc`} className={`${triggerClass} border-gray-200`}>
                      <SelectValue
                        placeholder={jobCategories.length > 0 ? 'Select Job Category' : 'Select a department first'}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {jobCategories.map((jc) => (
                        <SelectItem key={jc.id} value={jc.id}>
                          {jc.name} ({jc.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {canBeOutsourced(dept) && (
                <OutsourcedFields
                  idPrefix={draft.key}
                  value={draft.outsourced}
                  onChange={(outsourced) => update(draft.key, { outsourced })}
                  showErrors={!!error}
                />
              )}

              {showProperties && (
                <RolePropertyPicker
                  properties={properties}
                  selected={draft.locIds}
                  onChange={(locIds) => update(draft.key, { locIds })}
                  onApplyToAllRoles={onApplyToAllRoles ? () => onApplyToAllRoles(draft.locIds) : undefined}
                  reportsTo={reportsToFor?.(draft)}
                />
              )}

              {!showProperties && renderReportsTo?.(draft)}

              {error && <p className="text-xs font-semibold text-red-500">{error}</p>}
            </div>
          )
        })}

        {(canAddEmployee || canAddAdmin || canAddMedical) && (
          <div className="flex flex-wrap gap-2">
            {canAddEmployee && (
              <Button
                type="button"
                variant="outline"
                onClick={() => addRole('EMPLOYEE')}
                className="h-9 rounded-xl text-xs font-semibold text-[#005390]"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add another role
              </Button>
            )}
            {canAddAdmin && (
              <Button
                type="button"
                variant="outline"
                onClick={() => addRole('ADMIN')}
                className="h-9 rounded-xl text-xs font-semibold text-[#005390]"
              >
                <Plus className="w-4 h-4 mr-1" />
                {primaryRoleCode === 'ADMIN' || drafts.some((d) => d.roleCode === 'ADMIN')
                  ? 'Add another Admin role'
                  : 'Make Admin too'}
              </Button>
            )}
            {canAddMedical && (
              <Button
                type="button"
                variant="outline"
                onClick={() => addRole('DOCTOR')}
                className="h-9 rounded-xl text-xs font-semibold text-[#005390]"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Doctor or Nurse role
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
