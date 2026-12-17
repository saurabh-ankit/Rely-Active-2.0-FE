export interface LoginPayload {
  username: string
  password: string
  fcmToken?: string
  deviceId?: string
  platform?: 'WEB' | 'ANDROID' | 'IOS'
  appVersion?: string
}

export interface UserProfileData {
  id?: string
  user_id?: string
  first_name?: string | null
  last_name?: string | null
  firstName?: string | null
  lastName?: string | null
  phone?: string | null
  photo_url?: string | null
  photoUrl?: string | null
  designation?: string | null
  employee_code?: string | null
  employeeCode?: string | null
  date_of_joining?: string | null
  dateOfJoining?: string | null
}

export interface UserDepartmentData {
  id?: string
  code?: string
  flowCode?: string | null
  name?: string
}

export interface UserScopeData {
  roleCode?: string
  roleName?: string
  companyId?: string | null
  locationId?: string | null
  departmentId?: string | null
  departmentCode?: string | null
  departmentName?: string | null
  /** The department's flow (HK, RNM, ...), also for departments created in a flow. */
  departmentFlow?: string | null
  /** Own name of the role (e.g. "Facility Head"), when it has one. */
  roleLabel?: string | null
  /** Department name typed for the role (Admin, or an Operational Staff role's workflow). */
  departmentLabel?: string | null
}

export interface PlatformAccessData {
  crmEnabled: boolean
  canAccessActive: boolean
  canAccessCrm: boolean
  isActiveAdmin: boolean
  isDualAdmin: boolean
  canSwitchPlatform: boolean
  targetPlatform: 'ACTIVE' | 'CRM' | 'SELECT'
  crmEmail?: string | null
  crmRole?: string | null
  crmRedirectUrl?: string | null
}

export interface UserAuthData {
  id: string
  username?: string | null
  email?: string | null
  phone?: string | null
  avatar_url?: string | null
  avatarUrl?: string | null
  companyId?: string | null
  defaultLocationId?: string | null
  profile?: UserProfileData | null
  isSuperAdmin: boolean
  roles: string[]
  permissions: string[]
  scopes?: UserScopeData[]
  department?: UserDepartmentData | null
  isCrmUser?: boolean
  crmRole?: string | null
  platformAccess?: PlatformAccessData
  userLocations?: Array<{
    role?: { id?: string; code?: string; name?: string }
    department?: { id?: string; code?: string; flowCode?: string | null; name?: string }
  }>
}

export interface LoginResponseData {
  token: string
  user: UserAuthData
  platformAccess?: PlatformAccessData
}
