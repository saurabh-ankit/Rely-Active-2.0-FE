/** Names of the system roles. A role's own label is its designation, so the role is named from its code. */
export const ROLE_TITLES: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  EMPLOYEE: 'Operational Staff',
  OPERATIONAL_STAFF: 'Operational Staff',
  DOCTOR: 'Doctor',
  NURSE: 'Nurse',
  CAREGIVER: 'Caregiver',
}

/** The role itself (e.g. "Operational Staff"), not its designation. */
export const roleTitleOf = (r: { roleCode?: string | null; label?: string | null }) =>
  ROLE_TITLES[(r.roleCode || '').toUpperCase()] || r.label || r.roleCode || ''
