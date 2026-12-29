import type { DepartmentItem } from '@/lib/types'
import { IN_HOUSE_DRAFT, canBeOutsourced, outsourcedErrors, type OutsourcedDraft } from './outsourcedForm'

/** Helpers for an employee's extra roles (see AdditionalRolesSection). */

export type ExtraRoleCode = 'EMPLOYEE' | 'ADMIN' | 'DOCTOR' | 'NURSE'

export interface ExtraRoleDraft {
  key: string
  roleCode: ExtraRoleCode
  /** Name the role had when loaded (its designation's); the server sets it from the designation. */
  roleName: string
  /** An Admin role's department name as loaded (its designation's department). */
  departmentLabel: string
  departmentId: string
  /** Operational Staff and Admin: the role's designation (required). */
  designationId: string
  /** Admin: the department its designation is picked from (Admins have no departmentId). */
  adminDepartmentId: string
  /** The designation the role had when loaded (kept selectable even if switched off). */
  heldDesignation?: { id: string; name: string; departmentId: string } | null
  /** Department the role had when the form was loaded; lets the server keep its rows. */
  originalDepartmentId?: string | null
  jobCategoryId: string
  /** R&M and Concierge roles: in-house or outsourced. */
  outsourced: OutsourcedDraft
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
  designationId: '',
  adminDepartmentId: '',
  jobCategoryId: '',
  outsourced: IN_HOUSE_DRAFT,
  locIds: [],
  ...partial,
})

export const isMedical = (d: DepartmentItem) =>
  (d.code || '').toUpperCase() === 'MED' || d.name.toLowerCase() === 'medical'

/**
 * A department created without a workflow: only Admins can hold its designations, so it is never
 * offered for Operational Staff roles.
 */
export const isAdminOnlyDepartment = (d: Pick<DepartmentItem, 'isCustom' | 'flowCode'>) => !!d.isCustom && !d.flowCode

/** Names of the workflows (flows) a department works in. */
export const FLOW_NAMES: Record<string, string> = {
  FNB: 'Food & Beverage',
  SEC: 'Gate & Security',
  CON: 'Concierge',
  RNM: 'Repair & Maintenance',
  HK: 'Housekeeping',
  EVT: 'Events',
  ATT: 'Attendance',
  MED: 'Medical',
}

export const flowNameOf = (d: Pick<DepartmentItem, 'flowCode'> | null | undefined) =>
  FLOW_NAMES[(d?.flowCode || '').toUpperCase()] || ''

/** Standard departments first, then the custom ones, each by name. */
export const sortDepartmentsForSelect = (list: DepartmentItem[]) =>
  [...list].sort((a, b) => Number(!!a.isCustom) - Number(!!b.isCustom) || a.name.localeCompare(b.name))

/**
 * Why a department can't be chosen for a role ('' = it can): a person's roles each need their own
 * department and their own workflow (two departments of one workflow would give the same screens).
 * `otherDepartmentIds` are the departments of the person's other roles.
 */
export function departmentBlockReason(
  dept: DepartmentItem,
  otherDepartmentIds: string[],
  departments: DepartmentItem[],
): string {
  const others = otherDepartmentIds.filter(Boolean)
  if (others.includes(dept.id)) return 'used by another role'
  const flow = (dept.flowCode || '').toUpperCase()
  if (!flow) return ''
  const sameFlow = others
    .map((id) => departments.find((d) => d.id === id))
    .find((d) => d && (d.flowCode || '').toUpperCase() === flow)
  return sameFlow ? `${flowNameOf(dept) || flow} workflow used by another role` : ''
}

/** Problems with the extra roles, by draft key ('' = the section as a whole). */
export function validateExtraRoles(params: {
  drafts: ExtraRoleDraft[]
  primaryRoleCode: string
  primaryDepartmentId: string
  /** Designation of the role above (two Admin roles can't share one). */
  primaryDesignationId: string
  /** Properties of the role above (an Admin's properties can't be in another Admin role). */
  primaryLocIds?: string[]
  requireProperties: boolean
  /**
   * Location screens: the person's roles at other properties (not shown, kept as they are). A role
   * added here that matches one of them just adds this property to it.
   */
  otherRoles?: Array<{
    roleCode: string | null
    roleName: string | null
    departmentId: string | null
    designationId?: string | null
  }>
  /** All departments, to find each one's workflow (one role per workflow). */
  departments?: DepartmentItem[]
}): Record<string, string> {
  const { drafts, primaryRoleCode, primaryDepartmentId, primaryDesignationId, requireProperties } = params
  const otherRoles = params.otherRoles ?? []
  const errors: Record<string, string> = {}
  if (drafts.length === 0) return errors

  const usedDepts = new Map<string, string>()
  if (primaryDepartmentId) usedDepts.set(primaryDepartmentId, 'the role above')
  const flowOfId = (id: string) => ((params.departments ?? []).find((d) => d.id === id)?.flowCode || '').toUpperCase()
  const usedFlows = new Map<string, string>()
  if (primaryDepartmentId && flowOfId(primaryDepartmentId))
    usedFlows.set(flowOfId(primaryDepartmentId), 'the role above')
  // Two Admin roles can't share a designation (they would read as one role), like on the server.
  const usedAdminDesignations = new Set<string>()
  if (primaryRoleCode === 'ADMIN' && primaryDesignationId) usedAdminDesignations.add(primaryDesignationId)
  const matchesOtherRole = (d: ExtraRoleDraft) =>
    otherRoles.some(
      (o) =>
        (o.roleCode || '').toUpperCase() === d.roleCode &&
        (o.departmentId || '') === (d.roleCode === 'ADMIN' ? '' : d.departmentId),
    )
  for (const o of otherRoles) {
    if (o.departmentId) usedDepts.set(o.departmentId, 'a role at another property')
    if (o.departmentId && flowOfId(o.departmentId))
      usedFlows.set(flowOfId(o.departmentId), 'a role at another property')
    if ((o.roleCode || '').toUpperCase() === 'ADMIN' && o.designationId) usedAdminDesignations.add(o.designationId)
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
    if (canBeOutsourced((params.departments ?? []).find((x) => x.id === d.departmentId))) {
      const problem = Object.values(outsourcedErrors(d.outsourced))[0]
      if (problem) {
        errors[d.key] = `${label}: ${problem}.`
        return
      }
    }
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
      if (!d.designationId) {
        errors[d.key] = `${label}: choose a department and designation.`
        return
      }
      if (usedAdminDesignations.has(d.designationId)) {
        errors[d.key] = `${label}: another Admin role has this designation. Combine their properties into one role.`
        return
      }
      usedAdminDesignations.add(d.designationId)
      return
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
    const flow = flowOfId(d.departmentId)
    const flowClash = flow ? usedFlows.get(flow) : undefined
    if (flowClash) {
      errors[d.key] =
        `${label}: the ${FLOW_NAMES[flow] || flow} workflow is already used by ${flowClash}. A person can have one role per workflow.`
      return
    }
    if (flow) usedFlows.set(flow, label)
    if (d.roleCode === 'EMPLOYEE' && !d.designationId) {
      errors[d.key] = `${label}: choose a designation.`
      return
    }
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
