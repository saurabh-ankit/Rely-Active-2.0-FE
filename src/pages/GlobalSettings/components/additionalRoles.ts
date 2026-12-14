import type { DepartmentItem } from '@/lib/types'

/** Helpers for an employee's extra roles (see AdditionalRolesSection). */

export type ExtraRoleCode = 'EMPLOYEE' | 'ADMIN' | 'DOCTOR' | 'NURSE'

export interface ExtraRoleDraft {
  key: string
  roleCode: ExtraRoleCode
  /** Own name of the role (Operational Staff or Admin); empty = the role's name. */
  roleName: string
  /** Department name of the role (free text); for Operational Staff it renames the workflow's department. */
  departmentLabel: string
  departmentId: string
  /** Department the role had when the form was loaded; lets the server keep its rows. */
  originalDepartmentId?: string | null
  jobCategoryId: string
  locIds: string[]
}

/** Roles that can be combined with others (Operational Staff, once per department). */
export const COMBINABLE_ROLE_CODES = ['EMPLOYEE']
/** Roles that can also be an Admin (at their own properties, which may overlap). */
export const MEDICAL_ADMIN_ROLE_CODES = ['DOCTOR', 'NURSE']

/** The extra roles a person with this main role can add (none: the role is held on its own). */
export function extraRoleChoicesFor(primaryRoleCode: string): ExtraRoleCode[] {
  const code = (primaryRoleCode || '').toUpperCase()
  if (COMBINABLE_ROLE_CODES.includes(code)) return ['EMPLOYEE']
  // A Doctor or Nurse can also be an Admin (one or more Admin roles).
  if (MEDICAL_ADMIN_ROLE_CODES.includes(code)) return ['ADMIN']
  // An Admin can hold more Admin roles (each with its own department, name and properties),
  // and can also work as a Doctor or Nurse (one such role).
  if (code === 'ADMIN') return ['ADMIN', 'DOCTOR', 'NURSE']
  return []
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
  departmentLabel: '',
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
  /** Properties of the role above (an Admin's properties can't be in another Admin role). */
  primaryLocIds?: string[]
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
  // Role names (when given) must differ, like on the server.
  const usedNames = new Set<string>()
  if (primaryRoleName.trim()) usedNames.add(primaryRoleName.trim().toLowerCase())
  const matchesOtherRole = (d: ExtraRoleDraft) =>
    otherRoles.some(
      (o) =>
        (o.roleCode || '').toUpperCase() === d.roleCode &&
        (o.departmentId || '') === (d.roleCode === 'ADMIN' ? '' : d.departmentId),
    )
  for (const o of otherRoles) {
    if (o.departmentId) usedDepts.set(o.departmentId, 'a role at another property')
    if (o.roleName?.trim()) usedNames.add(o.roleName.trim().toLowerCase())
  }

  const allowed = extraRoleChoicesFor(primaryRoleCode)
  let medical = MEDICAL_ADMIN_ROLE_CODES.includes(primaryRoleCode) ? 1 : 0
  // Admin permissions are per property: a property belongs to one Admin role only.
  const adminLocs = new Map<string, string>()
  if (primaryRoleCode === 'ADMIN') {
    for (const id of params.primaryLocIds ?? []) adminLocs.set(id, 'the Admin role above')
  }
  drafts.forEach((d, i) => {
    const label = d.roleCode === 'ADMIN' ? `Admin role ${i + 2}` : `Role ${i + 2}`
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
      // Medical role of an Admin: the Medical department is set for it.
      const name = d.roleCode === 'DOCTOR' ? 'Doctor' : 'Nurse'
      if (++medical > 1) errors[d.key] = 'Only one Doctor or Nurse role can be held.'
      else if (!d.departmentId) errors[d.key] = `${name}: the Medical department is missing.`
      else if (requireProperties && d.locIds.length === 0) errors[d.key] = `${name}: choose at least one property.`
      return
    }
    if (d.roleCode === 'ADMIN') {
      // No department or job category: only the properties they administer.
      if (requireProperties && d.locIds.length === 0) {
        errors[d.key] = `${label}: choose at least one property.`
        return
      }
      const clash = d.locIds.map((id) => adminLocs.get(id)).find(Boolean)
      if (clash) {
        errors[d.key] =
          `${label}: a property chosen here is already in ${clash}. Each property can be in one Admin role only.`
        return
      }
      for (const id of d.locIds) adminLocs.set(id, label)
      const name = d.roleName.trim()
      if (name) {
        if (usedNames.has(name.toLowerCase())) {
          errors[d.key] = `${label}: the name "${name}" is already used.`
          return
        }
        usedNames.add(name.toLowerCase())
      }
      return
    }
    const name = d.roleName.trim()
    if (name) {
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
