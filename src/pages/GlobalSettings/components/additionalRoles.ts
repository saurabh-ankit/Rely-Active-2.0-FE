import type { DepartmentItem } from '@/lib/types'

/** Helpers for an employee's extra roles (see AdditionalRolesSection). */

export type ExtraRoleCode = 'EMPLOYEE' | 'OTHER' | 'ADMIN' | 'DOCTOR' | 'NURSE'

export interface ExtraRoleDraft {
  key: string
  roleCode: ExtraRoleCode
  roleName: string
  departmentId: string
  /** Department the role had when the form was loaded; lets the server keep its rows. */
  originalDepartmentId?: string | null
  jobCategoryId: string
  locIds: string[]
}

/** Roles that can be combined with others. */
export const COMBINABLE_ROLE_CODES = ['EMPLOYEE', 'OTHER']
/** Roles that can also be a Property Admin (at their own properties, which may overlap). */
export const MEDICAL_ADMIN_ROLE_CODES = ['DOCTOR', 'NURSE']

/** The extra roles a person with this main role can add (none: the role is held on its own). */
export function extraRoleChoicesFor(primaryRoleCode: string): ExtraRoleCode[] {
  const code = (primaryRoleCode || '').toUpperCase()
  if (COMBINABLE_ROLE_CODES.includes(code)) return ['EMPLOYEE', 'OTHER']
  if (MEDICAL_ADMIN_ROLE_CODES.includes(code)) return ['ADMIN']
  // A Property Admin can also work as a Doctor or Nurse (optional).
  if (code === 'ADMIN') return ['DOCTOR', 'NURSE']
  return []
}

/** The extra roles a main role can have are one Property Admin, or one Doctor or Nurse. */
export const isSingleExtraRole = (primaryRoleCode: string) => {
  const choices = extraRoleChoicesFor(primaryRoleCode)
  return choices.length > 0 && !choices.includes('EMPLOYEE')
}

/** Whether these extra roles can stay when the main role changes to `primaryRoleCode`. */
export const extrasFitRole = (drafts: ExtraRoleDraft[], primaryRoleCode: string) => {
  const allowed = extraRoleChoicesFor(primaryRoleCode)
  return drafts.every((d) => allowed.includes(d.roleCode))
}

let draftSeq = 0
export const newExtraRoleDraft = (
  partial: Partial<ExtraRoleDraft> & Pick<ExtraRoleDraft, 'roleCode'>,
): ExtraRoleDraft => ({
  key: `role-${Date.now()}-${draftSeq++}`,
  roleName: '',
  departmentId: '',
  jobCategoryId: '',
  locIds: [],
  ...partial,
})

export const isMedical = (d: DepartmentItem) =>
  (d.code || '').toUpperCase() === 'MED' || d.name.toLowerCase() === 'medical'

/** Problems with the extra roles, by draft key ('' = the section as a whole). */
export function validateExtraRoles(params: {
  drafts: ExtraRoleDraft[]
  primaryRoleCode: string
  primaryDepartmentId: string
  primaryRoleName: string
  requireProperties: boolean
  /**
   * Location screens: the person's roles at other properties (not shown, kept as they are). A role
   * added here that matches one of them just adds this property to it.
   */
  otherRoles?: Array<{ roleCode: string | null; roleName: string | null; departmentId: string | null }>
}): Record<string, string> {
  const { drafts, primaryRoleCode, primaryDepartmentId, primaryRoleName, requireProperties } = params
  const otherRoles = params.otherRoles ?? []
  const errors: Record<string, string> = {}
  if (drafts.length === 0) return errors

  const usedDepts = new Map<string, string>()
  if (primaryDepartmentId) usedDepts.set(primaryDepartmentId, 'the role above')
  const usedNames = new Set<string>()
  if (primaryRoleCode === 'OTHER' && primaryRoleName.trim()) usedNames.add(primaryRoleName.trim().toLowerCase())
  let employees = primaryRoleCode === 'EMPLOYEE' ? 1 : 0
  const matchesOtherRole = (d: ExtraRoleDraft) =>
    otherRoles.some(
      (o) =>
        (o.roleCode || '').toUpperCase() === d.roleCode &&
        (o.departmentId || '') === (d.roleCode === 'ADMIN' ? '' : d.departmentId) &&
        (d.roleCode !== 'OTHER' || (o.roleName || '').trim().toLowerCase() === d.roleName.trim().toLowerCase()),
    )
  for (const o of otherRoles) {
    if (o.departmentId) usedDepts.set(o.departmentId, 'a role at another property')
    if ((o.roleCode || '').toUpperCase() === 'OTHER' && o.roleName) usedNames.add(o.roleName.trim().toLowerCase())
    if ((o.roleCode || '').toUpperCase() === 'EMPLOYEE') employees++
  }

  const allowed = extraRoleChoicesFor(primaryRoleCode)
  let admins = 0
  drafts.forEach((d, i) => {
    const label = d.roleCode === 'ADMIN' ? 'Property Admin' : `Role ${i + 2}`
    // The same role as one held at another property: it is extended to this property.
    if (d.originalDepartmentId === undefined && matchesOtherRole(d)) {
      if (requireProperties && d.locIds.length === 0) errors[d.key] = `${label}: choose at least one property.`
      return
    }
    if (!allowed.includes(d.roleCode)) {
      errors[d.key] = `${label}: this role can't be added to the role above.`
      return
    }
    if (d.roleCode === 'DOCTOR' || d.roleCode === 'NURSE') {
      // Medical role of a Property Admin: the Medical department is set for it.
      const name = d.roleCode === 'DOCTOR' ? 'Doctor' : 'Nurse'
      if (++admins > 1) errors[d.key] = 'Only one Doctor or Nurse role can be added.'
      else if (!d.departmentId) errors[d.key] = `${name}: the Medical department is missing.`
      else if (requireProperties && d.locIds.length === 0) errors[d.key] = `${name}: choose at least one property.`
      return
    }
    if (d.roleCode === 'ADMIN') {
      // No department or job category: only the properties they administer.
      if (++admins > 1) errors[d.key] = 'Only one Property Admin role can be added.'
      else if (requireProperties && d.locIds.length === 0) errors[d.key] = `${label}: choose at least one property.`
      return
    }
    if (d.roleCode === 'EMPLOYEE' && ++employees > 1) {
      errors[d.key] = 'An employee can have only one Operational Staff role.'
      return
    }
    if (d.roleCode === 'OTHER') {
      const name = d.roleName.trim()
      if (!name) {
        errors[d.key] = `${label}: enter a role name.`
        return
      }
      if (usedNames.has(name.toLowerCase())) {
        errors[d.key] = `${label}: the name "${name}" is already used.`
        return
      }
      usedNames.add(name.toLowerCase())
    }
    if (!d.departmentId) {
      errors[d.key] = `${label}: choose a department.`
      return
    }
    const clash = usedDepts.get(d.departmentId)
    if (clash) {
      errors[d.key] = `${label}: this department is already used by ${clash}. Each role needs its own department.`
      return
    }
    usedDepts.set(d.departmentId, label)
    if (d.roleCode === 'EMPLOYEE' && !d.jobCategoryId) {
      errors[d.key] = `${label}: choose a job category.`
      return
    }
    if (requireProperties && d.locIds.length === 0) {
      errors[d.key] = `${label}: choose at least one property.`
    }
  })
  return errors
}
