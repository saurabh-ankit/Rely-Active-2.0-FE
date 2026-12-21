/** An Operational Staff or Admin role that has no designation yet (to be chosen on the next edit). */
export const needsDesignation = (r: { roleCode?: string | null; designationId?: string | null }) =>
  ['EMPLOYEE', 'ADMIN'].includes((r.roleCode || '').toUpperCase()) && !r.designationId
