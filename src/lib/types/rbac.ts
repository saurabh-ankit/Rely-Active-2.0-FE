export interface PermissionItem {
  id: string
  module_id: string
  name: string
  code: string
  action: string
  description?: string | null
  module?: {
    id: string
    name: string
    code: string
  }
}

export interface ModuleItem {
  id: string
  name: string
  code: string
  description?: string | null
  icon?: string | null
  permissions?: PermissionItem[]
}

export interface RoleItem {
  id: string
  name: string
  code: string
  description?: string | null
  is_system: boolean
  isActive: boolean
  permissions?: PermissionItem[]
}

export interface JobCategoryItem {
  id: string
  departmentId?: string
  code: string
  name: string
  description?: string | null
  isActive?: boolean
}

/** A designation (job title) in a department, e.g. "Driver". */
export interface DesignationItem {
  id: string
  name: string
}

export interface DepartmentItem {
  id: string
  name: string
  code: string
  /** The flow (L3 screens, web module) the department works in, e.g. HK or RNM. */
  flowCode?: string | null
  /** Created by an admin (not one of the standard departments). */
  isCustom?: boolean
  description?: string | null
  isActive: boolean
  jobCategories?: JobCategoryItem[]
  /** Its active designations, in order. */
  designations?: DesignationItem[]
}

/** A flow a new department can work in. */
export interface DepartmentFlowItem {
  code: string
  name: string
}

export interface CreateDepartmentInput {
  name: string
  flowCode: string
}

/** A department as the Departments screen in Global Settings shows it. */
export interface ManagedDepartmentItem {
  id: string
  code: string
  name: string
  description?: string | null
  flowCode: string | null
  flowName: string | null
  isCustom: boolean
  isActive: boolean
  /** People holding a role in this department. */
  staffCount: number
  /** Admins whose designation is in this department. */
  adminCount?: number
  /** Every designation (active or not) with how many people hold it. */
  designations?: ManagedDesignationItem[]
  /** Its job categories; a custom department's are its workflow's (it has none of its own). */
  jobCategories: Array<{
    id: string
    code: string
    name: string
    description?: string | null
    isActive: boolean
    staffCount: number
  }>
}

export interface ManagedDesignationItem {
  id: string
  name: string
  isActive: boolean
  staffCount: number
}

/** Changes to a custom department (its job categories are its workflow's). */
export interface UpdateDepartmentInput {
  name?: string
  flowCode?: string
  isActive?: boolean
}

export interface ResourceItem {
  id: string
  /** Module key (e.g. `FNB`) or sub-module key (e.g. `FNB.ORDERS`). */
  key: string
  name: string
  description?: string | null
  isActive?: boolean
  sortOrder?: number
  /** Parent module key for a sub-module; null for a module. */
  parentKey?: string | null
}
