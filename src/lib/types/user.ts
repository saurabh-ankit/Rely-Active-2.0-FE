export interface UserRoleItem {
  id: string
  user_id: string
  role_id: string
  company_id?: string | null
  location_id?: string | null
  department_id?: string | null
  role?: {
    id: string
    name: string
    code: string
    description?: string | null
  }
}

/** Vendor details of an outsourced role. Only agencyName is sent to people who can't manage employees. */
export interface OutsourcedDetails {
  agencyName: string | null
  gstNumber?: string | null
  upiId?: string | null
  bankAccountName?: string | null
  bankAccountNumber?: string | null
  bankIfsc?: string | null
  /** null = the property's billing rule applies. */
  commissionType?: 'PERCENTAGE' | 'FIXED' | null
  commissionValue?: number | null
}

export type OutsourcedInput = Partial<OutsourcedDetails> & { commissionReason?: string }

/** One of a person's roles (from the API's `roles`): a department, at the properties it covers. */
export interface UserRoleSummary {
  roleId: string | null
  roleCode: string | null
  /** Own name of an Operational Staff or Admin role, e.g. "Driver". */
  roleName: string | null
  /** What to show: the role's own name, else the system role's name. */
  label: string
  /** Department name typed for the role (Admin, or an Operational Staff role's workflow). */
  departmentLabel?: string | null
  departmentId: string | null
  department: { id: string; code: string; name: string; flowCode?: string | null } | null
  jobCategoryId: string | null
  jobCategory: { id: string; code: string | null; name: string } | null
  /** Operational Staff and Admin: the role's designation (an Admin's department is the designation's). */
  designationId?: string | null
  designation?: { id: string; name: string; departmentId: string; isActive: boolean } | null
  locIds: string[]
  /** locId → user_locations row id (the role at that property). */
  userLocationIds: Record<string, string>
  locations: Array<{ locId: string; userLocationId: string; name: string | null }>
  /** Amenities Staff: the property amenities (property_amenities ids) the role looks after. */
  amenityIds?: string[]
  amenities?: Array<{ propertyAmenityId: string; locId: string; name: string | null }>
  /** R&M and Concierge staff: vendor details when outsourced, null when in-house. */
  outsourced?: OutsourcedDetails | null
}

export interface UserItem {
  id: string
  /** The person's roles, one per department (Operational Staff first). */
  roles?: UserRoleSummary[]
  /** Set by the users list: holds the SUPER_ADMIN role (all properties). */
  isSuperAdmin?: boolean
  /** The seeded superadmin account, whose role cannot be changed. */
  isSeededSuperAdmin?: boolean
  username?: string | null
  email?: string | null
  phone?: string | null
  status: string
  isActive: boolean
  isCrmUser?: boolean
  /** Rely CRM job category code (name comes live from the CRM API). */
  crmJobCategoryCode?: string | null
  /** Email of the user's Rely CRM reporting manager. */
  crmReportingToEmail?: string | null
  sourceSystem?: string
  company_id?: string | null
  default_location_id?: string | null
  defaultLocationId?: string | null
  profile?: {
    firstName?: string | null
    first_name?: string | null
    lastName?: string | null
    last_name?: string | null
    phone?: string | null
    dateOfJoining?: string | null
    date_of_joining?: string | null
    employeeCode?: string | null
    employee_code?: string | null
    gender?: string | null
    dateOfBirth?: string | null
    date_of_birth?: string | null
    emergencyContact?: string | null
    emergency_contact?: string | null
    bloodGroup?: string | null
    blood_group?: string | null
    address?: string | null
    qualification?: string | null
    experience?: string | null
    consultantFee?: number | string | null
    consultant_fee?: number | string | null
    photoUrl?: string | null
    photo_url?: string | null
    weekOffDays?: Array<'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'> | null
    week_off_days?: Array<'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'> | null
  } | null
  lastLogin?: string | null
  last_login?: string | null
  userRoles?: UserRoleItem[]
  userLocations?: Array<{
    id: string
    userId: string
    locId: string
    roleId?: string | null
    roleName?: string | null
    departmentLabel?: string | null
    companyId?: string | null
    departmentId?: string | null
    jobCategoryId?: string | null
    department?: {
      id: string
      name: string
      code: string
      flowCode?: string | null
      description?: string | null
    }
    departmentName?: string
    jobCategoryName?: string
    role?: {
      id: string
      name: string
      code: string
      description?: string | null
    }
    jobCategory?: {
      id: string
      name: string
      code: string
      description?: string | null
    }
    managerId?: string | null
    manager?: {
      id: string
      username?: string
      email?: string
      phone?: string
      profile?: {
        firstName?: string
        lastName?: string
      }
    }
  }>
  assignedProperties?: Array<{ id: string; property_name: string }>
  /** Doctors only — returned by user list/detail APIs. */
  specializations?: Array<{
    id: string
    name: string
    code: string
    description?: string | null
    isPrimary?: boolean
  }>
  createdAt: string
}

export interface CreateUserPayload {
  username?: string
  first_name: string
  last_name?: string
  email?: string
  phone?: string
  password?: string
  dateOfJoining?: string
  date_of_joining?: string
  employee_code?: string
  employeeCode?: string
  gender?: string
  date_of_birth?: string
  dateOfBirth?: string
  emergency_contact?: string
  emergencyContact?: string
  blood_group?: string
  bloodGroup?: string
  address?: string
  qualification?: string
  experience?: string
  /** Visiting doctors (MED_VISITING) only — mandatory when that job category is selected. */
  consultantFee?: number | null
  consultant_fee?: number | null
  roleCode?: string
  departmentId?: string
  jobCategoryId?: string
  managerId?: string | null
  /** CRM users: Rely CRM job category code and reporting manager email (both from /crm/options). */
  crmJobCategoryCode?: string | null
  crmReportingToEmail?: string | null
  propertyIds?: string[]
  locIds?: string[]
  /** Doctors only: specializations to assign with the user. */
  specializationIds?: string[]
  primarySpecializationId?: string
  companyId?: string
  defaultLocationId?: string
  weekOffDays?: Array<'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'> | null
  week_off_days?: Array<'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday'> | null
  /** Every role of the person with its properties; replaces the whole set. */
  roles?: UserRoleInput[]
  /** Reports to, per property (property id → admin user id, or null). */
  propertyManagers?: Record<string, string | null>
  /** Reports to per role at a property (departmentId null = the Admin role). */
  reportsTo?: Array<{ locId: string; departmentId: string | null; managerId: string | null }>
}

/** One role sent to the server: Operational Staff (named or not), Admin, or any single role. */
export interface UserRoleInput {
  roleCode: string
  roleName?: string | null
  /** Department name typed for the role (Admin, or an Operational Staff role's workflow). */
  departmentLabel?: string | null
  departmentId?: string | null
  /** The department the role had when loaded, so its rows are kept (not recreated). */
  originalDepartmentId?: string | null
  jobCategoryId?: string | null
  /** Vendor details = outsourced, null = in-house, left out = as it is. */
  outsourced?: OutsourcedInput | null
  locIds: string[]
}

export type UpdateUserPayload = Partial<CreateUserPayload>

/** A Rely CRM user who can be a Reporting To manager; identified by email. */
export interface CrmReportingManager {
  email: string
  fullName: string
  role: string
  roleName: string
}

/** A Rely CRM job category; identified by its code. */
export interface CrmJobCategoryOption {
  code: string
  name: string
  description?: string | null
  crmRole: string
  requiresReportingTo: boolean
  accessScope?: string | null
  /** Emails of the managers this job category may report to, as decided by Rely CRM. */
  reportingManagerEmails: string[]
}

export interface CrmUserOptionsResponse {
  departmentId: string
  jobCategories: CrmJobCategoryOption[]
  reportingManagers: CrmReportingManager[]
}

export interface UserLocationPermissionItem {
  id: string
  userId: string
  locationId: string
  resourceKey: string
  permission: 'view' | 'create' | 'update' | 'delete'
}
