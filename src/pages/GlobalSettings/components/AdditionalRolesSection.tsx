import type { ReactNode } from 'react'
import { Plus, ShieldCheck, Stethoscope, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { DepartmentItem } from '@/lib/types'
import {
  type ExtraRoleCode,
  type ExtraRoleDraft,
  extraRoleChoicesFor,
  isMedical,
  isSingleExtraRole,
  newExtraRoleDraft,
} from './additionalRoles'
import { RolePropertyPicker } from './RolePropertyPicker'

/**
 * An employee's extra roles, on top of the role chosen above. Operational Staff and named
 * "Other" roles (e.g. Driver) can be combined; each role works in one department (the flow the
 * staff app opens) at its own properties. A Doctor or Nurse can instead add Property Admin, at
 * any properties (the same ones as their medical role too), and a Property Admin can add a
 * Doctor or Nurse role.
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
}: AdditionalRolesSectionProps) {
  const operationalDepartments = departments.filter((d) => !isMedical(d) && d.isActive !== false)
  const hasEmployee = primaryRoleCode === 'EMPLOYEE' || drafts.some((d) => d.roleCode === 'EMPLOYEE')

  const update = (key: string, patch: Partial<ExtraRoleDraft>) =>
    onChange(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)))

  const choices = extraRoleChoicesFor(primaryRoleCode)
  const adminOnly = choices.length === 1 && choices[0] === 'ADMIN'
  const medicalOnly = choices.includes('DOCTOR')
  // Doctor/Nurse + Property Admin: one extra role only.
  const canAdd = choices.length > 0 && !(isSingleExtraRole(primaryRoleCode) && drafts.length > 0)

  const medDepartment = departments.find((d) => isMedical(d))
  const medCategories = medDepartment?.jobCategories || []
  const inhouseId = medCategories.find(isInhouse)?.id || ''
  const categoriesFor = (code: ExtraRoleCode) =>
    medCategories.filter((jc) => isInhouse(jc) || (code === 'DOCTOR' && isVisiting(jc)))

  const addRole = () =>
    onChange([
      ...drafts,
      adminOnly
        ? newExtraRoleDraft({ roleCode: 'ADMIN', locIds: [] })
        : medicalOnly
          ? newExtraRoleDraft({
              roleCode: 'DOCTOR',
              departmentId: medDepartment?.id || '',
              jobCategoryId: inhouseId,
              locIds: [],
            })
          : newExtraRoleDraft({ roleCode: 'OTHER', locIds: [...defaultLocIds] }),
    ])

  return (
    // Part of the "Role & Operational Department" card: the person's other roles, under the main one.
    <section aria-label="Additional roles" className="border-t border-gray-100 pt-4 space-y-4">
      {errors[''] && <p className="text-xs font-semibold text-red-500">{errors['']}</p>}
      <div className="space-y-4">
        {drafts.map((draft, i) => {
          const usedElsewhere = new Set(
            [primaryDepartmentId, ...drafts.filter((d) => d.key !== draft.key).map((d) => d.departmentId)].filter(
              Boolean,
            ),
          )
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
                  />
                )}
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
                    Property Admin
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
                {showProperties ? (
                  <RolePropertyPicker
                    label="Properties they administer"
                    properties={properties}
                    selected={draft.locIds}
                    onChange={(locIds) => update(draft.key, { locIds })}
                    onApplyToAllRoles={onApplyToAllRoles ? () => onApplyToAllRoles(draft.locIds) : undefined}
                  />
                ) : (
                  <p className="text-xs text-gray-500">Property Admin at this property.</p>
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
                <span className="text-xs font-bold text-gray-700">Role {i + 2}</span>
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
                  <Label htmlFor={`${draft.key}-role`} className="block text-xs font-semibold text-gray-700 mb-1.5">
                    System Role <span className="text-red-500 font-bold">*</span>
                  </Label>
                  <Select
                    value={draft.roleCode}
                    onValueChange={(val) =>
                      update(draft.key, {
                        roleCode: (val as ExtraRoleCode) || 'OTHER',
                        ...(val === 'EMPLOYEE' ? { roleName: '' } : { jobCategoryId: draft.jobCategoryId }),
                      })
                    }
                  >
                    <SelectTrigger id={`${draft.key}-role`} className={`${triggerClass} border-gray-200`}>
                      <SelectValue placeholder="Select Role" />
                    </SelectTrigger>
                    <SelectContent>
                      {(!hasEmployee || draft.roleCode === 'EMPLOYEE') && (
                        <SelectItem value="EMPLOYEE">Operational Staff (EMPLOYEE)</SelectItem>
                      )}
                      <SelectItem value="OTHER">Other (OTHER)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {draft.roleCode === 'OTHER' && (
                  <Input
                    id={`${draft.key}-name`}
                    label="Role Name"
                    required
                    maxLength={100}
                    placeholder="e.g. Driver"
                    value={draft.roleName}
                    onChange={(e) => update(draft.key, { roleName: e.target.value })}
                  />
                )}

                <div>
                  <Label htmlFor={`${draft.key}-dept`} className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Department / Workflow <span className="text-red-500 font-bold">*</span>
                  </Label>
                  <Select
                    value={draft.departmentId || undefined}
                    onValueChange={(val) => update(draft.key, { departmentId: val || '', jobCategoryId: '' })}
                  >
                    <SelectTrigger id={`${draft.key}-dept`} className={`${triggerClass} border-gray-200`}>
                      <SelectValue placeholder="Select Department" />
                    </SelectTrigger>
                    <SelectContent>
                      {operationalDepartments.map((d) => (
                        <SelectItem key={d.id} value={d.id} disabled={usedElsewhere.has(d.id)}>
                          {d.name} ({d.code}){usedElsewhere.has(d.id) ? ' — used by another role' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor={`${draft.key}-jc`} className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Job Category{' '}
                    {draft.roleCode === 'EMPLOYEE' ? (
                      <span className="text-red-500 font-bold">*</span>
                    ) : (
                      <span className="font-normal text-gray-400">(optional)</span>
                    )}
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

              {showProperties && (
                <RolePropertyPicker
                  properties={properties}
                  selected={draft.locIds}
                  onChange={(locIds) => update(draft.key, { locIds })}
                  onApplyToAllRoles={onApplyToAllRoles ? () => onApplyToAllRoles(draft.locIds) : undefined}
                />
              )}

              {error && <p className="text-xs font-semibold text-red-500">{error}</p>}
            </div>
          )
        })}

        {canAdd && (
          <Button
            type="button"
            variant="outline"
            onClick={addRole}
            className="h-9 rounded-xl text-xs font-semibold text-[#005390]"
          >
            <Plus className="w-4 h-4 mr-1" />
            {adminOnly ? 'Make Property Admin too' : medicalOnly ? 'Add Doctor or Nurse role' : 'Add another role'}
          </Button>
        )}
      </div>
    </section>
  )
}
