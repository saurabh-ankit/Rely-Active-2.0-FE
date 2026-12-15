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
}

/** A flow a new department can work in. */
export interface DepartmentFlowItem {
  code: string
  name: string
}

export interface CreateDepartmentInput {
  name: string
  flowCode: string
  jobCategories?: string[]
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
