import { Label } from '@/components/ui/label'
import { useEffect, useState, type ChangeEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useForm, useWatch, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { ColumnDef } from '@tanstack/react-table'
import {
  DepartmentCell,
  EmployeeContact,
  EmployeeIdentity,
  EmployeeStatus,
  JoinedDate,
  DesignationList,
  RoleDepartmentList,
  ROLE_ROW_CLASS,
  ROLE_ROWS_CLASS,
} from '@/components/employees/EmployeeCells'
import { DataTable } from '@/components/ui/data-table'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import PageLoader from '@/components/shared/PageLoader'
import { BackButton } from '@/components/common/BackButton'
import {
  Building2,
  Check,
  Key,
  Lock,
  Mail,
  MapPin,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Stethoscope,
  User,
  UserCheck,
  UserPlus,
  Eye,
} from 'lucide-react'
import { useDebounce } from '@/hooks/useDebounce'
import { usePropertiesQuery } from '@/hooks/react-query/property'
import { useDepartmentsQuery, useRolesQuery } from '@/hooks/react-query/rbac'
import {
  useCreateUserMutation,
  useCrmJobCategoryName,
  useCrmReportingManagerName,
  useCrmUserOptionsQuery,
  useUpdateUserMutation,
  useUpdateUserPropertiesMutation,
  useUserByIdQuery,
  useUsersQuery,
} from '@/hooks/react-query/user'
import { useLocationStore } from '@/lib/stores/locationStore'
import { useAuth } from '@/hooks/useAuth'
import type { OutsourcedInput, RoleItem, UserItem, UserRoleSummary } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { notifyError, notifySuccess } from '@/utils/toast'
import { getSpecializationsAPI, type Specialization } from '@/lib/services/specializationService'
import { RoleModuleManagement } from './RoleModuleManagement'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { WEEK_DAYS } from '@/pages/ShiftRoster/utils'
import type { WeekDay } from '@/lib/types/roster'
import { AdditionalRolesSection } from './AdditionalRolesSection'
import { AmenityAssignmentPicker, type AmenityOption } from './AmenityAssignmentPicker'
import { RolePropertyPicker } from './RolePropertyPicker'
import { ManageLocationsDialog } from './ManageLocationsDialog'
import { renderDepartmentOptions } from './DepartmentSelectOptions'
import { AdminDepartmentDesignationFields, DesignationSelect } from './DesignationFields'
import { AdminReportsToSection, type ReportsToConfig } from './AdminReportsToSection'
import { OutsourcedFields } from './OutsourcedFields'
import {
  IN_HOUSE_DRAFT,
  canBeOutsourced,
  outsourcedErrors,
  toOutsourcedDraft,
  toOutsourcedInput,
  type OutsourcedDraft,
} from './outsourcedForm'
import {
  departmentBlockReason,
  extraRoleChoicesFor,
  extrasFitRole,
  isAdminOnlyDepartment,
  newExtraRoleDraft,
  validateExtraRoles,
  type ExtraRoleCode,
  type ExtraRoleDraft,
} from './additionalRoles'
import { needsDesignation } from '@/utils/designation'

const MAX_VISIBLE_PROPS = 3

const PropertyChip = ({ name }: { name: string }) => (
  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
    <Building2 className="w-3 h-3" />
    {name}
  </span>
)

/** First few properties as chips, the rest behind "+N more". */
const PropertyChipList = ({
  names,
  title,
  max = MAX_VISIBLE_PROPS,
}: {
  names: string[]
  title: string
  max?: number
}) => (
  <>
    {names.slice(0, max).map((pName) => (
      <PropertyChip key={pName} name={pName} />
    ))}
    {names.length > max && (
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex cursor-pointer items-center rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[10px] font-semibold text-gray-600 hover:bg-gray-100"
            />
          }
        >
          +{names.length - max} more
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-3" onClick={(e) => e.stopPropagation()}>
          <p className="mb-2 text-xs font-semibold text-gray-700">
            {title} ({names.length})
          </p>
          <div className="flex flex-wrap gap-1">
            {names.map((pName) => (
              <PropertyChip key={pName} name={pName} />
            ))}
          </div>
        </PopoverContent>
      </Popover>
    )}
  </>
)

/** Holds the Super Admin role (every property). */
const isSuperAdminUser = (u: UserItem) => {
  const roleObj = (u as unknown as Record<string, unknown>).role as { code?: string } | undefined
  return (
    !!u.isSuperAdmin ||
    roleObj?.code === 'SUPER_ADMIN' ||
    !!u.userLocations?.some((ul) => ul.role?.code === 'SUPER_ADMIN') ||
    !!u.userRoles?.some((ur) => ur.role?.code === 'SUPER_ADMIN')
  )
}

const ROLE_HIERARCHY_ORDER: Record<string, number> = {
  SUPER_ADMIN: 1,
  ADMIN: 2,
  MANAGER: 3,
  DOCTOR: 4,
  NURSE: 5,
  EMPLOYEE: 6,
  CAREGIVER: 7,
}

const sortRolesByHierarchy = (roleList: RoleItem[]) => {
  return [...roleList].sort((a, b) => {
    const rankA = ROLE_HIERARCHY_ORDER[a.code] ?? 99
    const rankB = ROLE_HIERARCHY_ORDER[b.code] ?? 99
    if (rankA !== rankB) return rankA - rankB
    return a.name.localeCompare(b.name)
  })
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_REGEX = /^[6-9][0-9]{9}$/
const NAME_REGEX = /^[a-zA-Z\s]+$/
// Any visible characters (special characters allowed), no spaces.
const USERNAME_REGEX = /^\S{3,30}$/
const EXPERIENCE_REGEX = /^\d{1,2}$/
const BLOOD_GROUP_VALUES = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] as const
const GENDER_VALUES = ['MALE', 'FEMALE', 'OTHER'] as const

const todayYmdLocal = (): string => {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Latest date of birth for someone who is 18 today. */
const latestAdultDobLocal = (): string => {
  const today = todayYmdLocal()
  return `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`
}

/** Reject incomplete/invalid/future date values from native date inputs. */
const sanitizePastDateOrEmpty = (
  el: HTMLInputElement,
  mode: 'change' | 'blur',
): { value: string; rejected: boolean } => {
  const today = todayYmdLocal()
  const value = el.value

  // While typing, browsers often report badInput for partial segments — don't interrupt.
  if (mode === 'change' && !value) {
    return { value: '', rejected: false }
  }

  const year = value ? Number(value.slice(0, 4)) : NaN
  const isFutureComplete =
    !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && (year > new Date().getFullYear() || value > today)

  const shouldReject =
    isFutureComplete || (mode === 'blur' && (el.validity.badInput || el.validity.rangeOverflow || isFutureComplete))

  if (shouldReject) {
    el.value = ''
    return { value: '', rejected: true }
  }

  return { value: value || '', rejected: false }
}

const lettersOnly = (value: string) => value.replace(/[^a-zA-Z\s]/g, '')
const digitsOnly = (value: string, maxLength?: number) => {
  const digits = value.replace(/\D/g, '')
  return typeof maxLength === 'number' ? digits.slice(0, maxLength) : digits
}
const phoneDigitsOnly = (value: string) => {
  let filtered = digitsOnly(value, 10)
  if (filtered.length > 0 && !/^[6-9]/.test(filtered)) {
    filtered = filtered.replace(/^[^6-9]+/, '')
  }
  return filtered
}

const userFormSchema = z
  .object({
    hasNoLogin: z.boolean().optional(),
    username: z
      .string()
      .trim()
      .min(1, 'Username is required')
      .regex(USERNAME_REGEX, 'Username must be 3–30 characters with no spaces'),
    firstName: z
      .string()
      .trim()
      .min(1, 'First name is required')
      .max(50, 'First name cannot exceed 50 characters')
      .regex(NAME_REGEX, 'First name can only contain letters and spaces'),
    lastName: z
      .string()
      .trim()
      .min(1, 'Last name is required')
      .max(50, 'Last name cannot exceed 50 characters')
      .regex(NAME_REGEX, 'Last name can only contain letters and spaces'),
    email: z
      .string()
      .trim()
      .min(1, 'Email address is required')
      .refine((val) => EMAIL_REGEX.test(val), {
        message: 'Invalid email address format',
      }),
    phone: z
      .string()
      .trim()
      .min(1, 'Phone number is required')
      .refine((val) => PHONE_REGEX.test(val) && val.length === 10, {
        message: 'Phone number must be 10 digits starting with 6, 7, 8, or 9',
      }),
    password: z
      .string()
      .optional()
      .refine((val) => !val || val.length >= 6, {
        message: 'Password must be at least 6 characters long',
      }),
    dateOfJoining: z
      .string()
      .min(1, 'Date of joining is required')
      .refine((val) => /^\d{4}-\d{2}-\d{2}$/.test(val), {
        message: 'Please enter a valid date of joining',
      })
      .refine((val) => val <= todayYmdLocal(), {
        message: 'Date of joining cannot be a future date',
      }),
    employeeCode: z.string().optional(),
    gender: z
      .string()
      .optional()
      .refine((val) => !val || GENDER_VALUES.includes(val as (typeof GENDER_VALUES)[number]), {
        message: 'Please select a valid gender',
      }),
    dateOfBirth: z
      .string()
      .optional()
      .refine((val) => !val || /^\d{4}-\d{2}-\d{2}$/.test(val), {
        message: 'Please enter a valid date of birth',
      })
      .refine((val) => !val || val <= todayYmdLocal(), {
        message: 'Date of birth cannot be a future date',
      })
      .refine((val) => !val || val <= latestAdultDobLocal(), {
        message: 'Employee must be 18 years or above',
      }),
    emergencyContact: z
      .string()
      .optional()
      .refine((val) => !val || (PHONE_REGEX.test(val.trim()) && val.trim().length === 10), {
        message: 'Contact number must start with a digit between 6-9 and be exactly 10 digits',
      }),
    bloodGroup: z
      .string()
      .optional()
      .refine((val) => !val || BLOOD_GROUP_VALUES.includes(val as (typeof BLOOD_GROUP_VALUES)[number]), {
        message: 'Please select a valid blood group',
      }),
    qualification: z
      .string()
      .optional()
      .refine((val) => !val || val.trim().length <= 150, {
        message: 'Qualification cannot exceed 150 characters',
      }),
    experience: z
      .string()
      .optional()
      .refine((val) => !val || EXPERIENCE_REGEX.test(val.trim()), {
        message: 'Experience must be a number between 0 and 99',
      }),
    address: z
      .string()
      .optional()
      .refine((val) => !val || val.trim().length <= 500, {
        message: 'Address cannot exceed 500 characters',
      }),
    selectedRoleCode: z.string().min(1, 'Role is required'),
    /** Own name of an Operational Staff or Admin role (e.g. Driver); empty = the role's name. */
    selectedRoleName: z.string().max(100, 'Role name cannot exceed 100 characters').optional(),
    /** Department name of an Admin or Operational Staff role (free text). */
    selectedDepartmentLabel: z.string().max(150, 'Department cannot exceed 150 characters').optional(),
    selectedDepartmentId: z.string().optional(),
    /** Operational Staff and Admin: the role's designation (required). */
    selectedDesignationId: z.string().optional(),
    /** Admin: the department the designation is picked from (Admins have no workflow department). */
    selectedAdminDepartmentId: z.string().optional(),
    selectedJobCategoryId: z.string().optional(),
    selectedManagerId: z.string().optional(),
    crmReportingToEmail: z.string().optional(),
    consultantFee: z.string().optional(),
    weekOffDays: z.array(z.enum(WEEK_DAYS as unknown as [WeekDay, ...WeekDay[]])).optional(),
  })
  .superRefine((data, ctx) => {
    const roleCode = (data.selectedRoleCode || '').toUpperCase()
    const isSpecialRole = ['SUPER_ADMIN', 'ADMIN'].includes(roleCode)
    if (roleCode === 'ADMIN' && !data.selectedAdminDepartmentId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Department is required',
        path: ['selectedAdminDepartmentId'],
      })
    }
    if (['ADMIN', 'EMPLOYEE'].includes(roleCode) && !data.selectedDesignationId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Designation is required', path: ['selectedDesignationId'] })
    }
    if (!isSpecialRole) {
      if (!data.selectedDepartmentId || !data.selectedDepartmentId.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Operational department is required',
          path: ['selectedDepartmentId'],
        })
      }
      if (!data.selectedJobCategoryId || !data.selectedJobCategoryId.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Job category is required',
          path: ['selectedJobCategoryId'],
        })
      }
    }
  })

type UserFormValues = z.infer<typeof userFormSchema>

interface AdminUserManagementProps {
  initialMode?: 'list' | 'create' | 'edit' | 'permissions'
  isLocationScoped?: boolean
}

export function AdminUserManagement({ initialMode = 'list', isLocationScoped = false }: AdminUserManagementProps) {
  const navigate = useNavigate()
  const { id: paramId, userId: paramUserId } = useParams<{ id?: string; userId?: string }>()

  const [searchTerm, setSearchTerm] = useState('')
  const debouncedSearch = useDebounce(searchTerm, 400)

  const selectedLocationId = useLocationStore((state) => state.selectedLocationId)
  const selectedLocationName = useLocationStore((state) => state.selectedLocationName)

  // Super admins are created and listed only from the global settings screen, and only by super admins.
  const { isSuperAdmin: isCallerSuperAdmin } = useAuth()
  const canManageSuperAdmins = !isLocationScoped && isCallerSuperAdmin

  // React Query Hooks
  const { data: users = [], isLoading: isLoadingUsers } = useUsersQuery(
    debouncedSearch,
    isLocationScoped ? selectedLocationId : null,
    canManageSuperAdmins,
  )
  const crmJobCategoryName = useCrmJobCategoryName(users)
  const crmReportingManagerName = useCrmReportingManagerName(users)
  const { data: fetchedUser, isLoading: isLoadingUser } = useUserByIdQuery(paramId)
  const isEditingSeededSuperAdmin =
    !!paramId && (fetchedUser?.isSeededSuperAdmin || fetchedUser?.username === 'superadmin')
  const isEditingSuperAdminRecord = !!paramId && Boolean(fetchedUser && isSuperAdminUser(fetchedUser))
  const { data: rawRoles = [] } = useRolesQuery()
  const { data: departments = [] } = useDepartmentsQuery()
  const { data: availableProperties = [] } = usePropertiesQuery()

  const createUserMutation = useCreateUserMutation()
  const [specializations, setSpecializations] = useState<Specialization[]>([])
  const [selectedSpecializationIds, setSelectedSpecializationIds] = useState<string[]>([])
  const [primarySpecializationId, setPrimarySpecializationId] = useState<string>('')
  const [specializationError, setSpecializationError] = useState<string | null>(null)
  const updateUserMutation = useUpdateUserMutation()
  const updateUserPropertiesMutation = useUpdateUserPropertiesMutation()

  const roles = sortRolesByHierarchy(rawRoles)

  // Edit user state
  const [editingUserId, setEditingUserId] = useState<string | null>(paramId || null)
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null)
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<Set<string>>(new Set())
  /** Roles on top of the one chosen in the form (Operational Staff / named Other roles only). */
  const [extraRoles, setExtraRoles] = useState<ExtraRoleDraft[]>([])
  const [extraRoleErrors, setExtraRoleErrors] = useState<Record<string, string>>({})
  /** The main role, when in R&M or Concierge: in-house or outsourced. */
  const [primaryOutsourced, setPrimaryOutsourced] = useState<OutsourcedDraft>(IN_HOUSE_DRAFT)
  const [showOutsourcedErrors, setShowOutsourcedErrors] = useState(false)
  /** Editing: the designation the main role had when loaded (kept selectable if switched off). */
  const [primaryHeldDesignation, setPrimaryHeldDesignation] = useState<{
    id: string
    name: string
    departmentId: string
  } | null>(null)
  /** Editing: the department the main role had when loaded (lets the server keep its rows). */
  const [primaryOriginalDeptId, setPrimaryOriginalDeptId] = useState<string | null | undefined>(undefined)
  /** Location screens: roles not shown in the form (held at other properties); saved unchanged. */
  const [keptRoles, setKeptRoles] = useState<UserRoleSummary[]>([])
  /** The extra roles as loaded, to tell which ones were removed on this screen. */
  const [loadedExtras, setLoadedExtras] = useState<ExtraRoleDraft[]>([])
  /** Amenities Staff: the property amenities their Amenities role looks after (property_amenities ids). */
  const [amenityIds, setAmenityIds] = useState<string[]>([])
  /** Property of each amenity id (from the loaded role and the amenity lists). */
  const [amenityPropertyOf, setAmenityPropertyOf] = useState<Record<string, string>>({})
  const [amenityError, setAmenityError] = useState<string | null>(null)
  /** Each property's "reports to": kept as-is on save, and chosen in the form for Admin properties. */
  /**
   * Reports to, per role (department) at each property: role key → locId → admin id (null = Not
   * reporting). The role key is its department, or ADMIN for the Admin role (one per property).
   */
  const [reporting, setReporting] = useState<Record<string, Record<string, string | null>>>({})
  const setRoleReporting = (key: string, next: Record<string, string | null>) =>
    setReporting((prev) => ({ ...prev, [key]: next }))
  /** A role's Reports to, for the pickers beside its properties. */
  const reportsToConfig = (key: string, mode: 'admin' | 'staff', departmentName?: string): ReportsToConfig => ({
    mode,
    userId: editingUserId || paramId || null,
    value: reporting[key] || {},
    onChange: (next) => setRoleReporting(key, next),
    label: mode === 'admin' ? departmentName : `Reports to${departmentName ? ` · ${departmentName}` : ''}`,
  })
  /** Reports to for every role being saved, at each of its properties (one per role × property). */
  const reportsToPayload = (
    roles: Array<{ roleCode: string; departmentId: string | null; locIds: string[] }> | undefined,
  ) => {
    const out = new Map<string, { locId: string; departmentId: string | null; managerId: string | null }>()
    for (const r of roles || []) {
      const isAdmin = r.roleCode === 'ADMIN'
      const key = isAdmin ? 'ADMIN' : r.departmentId
      if (!key) continue
      for (const locId of r.locIds) {
        out.set(`${key}|${locId}`, {
          locId,
          departmentId: isAdmin ? null : r.departmentId,
          managerId: reporting[key]?.[locId] ?? null,
        })
      }
    }
    return [...out.values()]
  }
  /** Employee whose per-role properties are open in "Manage Locations". */
  const [manageLocationsUser, setManageLocationsUser] = useState<UserItem | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [propertySelectionError, setPropertySelectionError] = useState<string | null>(null)
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState('ALL')
  const [selectedJobCategoryFilter, setSelectedJobCategoryFilter] = useState('ALL')
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('ALL')
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('ALL')
  const [selectedDesignationFilter, setSelectedDesignationFilter] = useState('ALL')
  const [selectedLocationFilter, setSelectedLocationFilter] = useState('ALL')
  const [selectedUserTypeTab, setSelectedUserTypeTab] = useState<'ALL' | 'ACTIVE_STAFF' | 'CRM_USERS'>('ALL')
  const [credentialsUnlocked, setCredentialsUnlocked] = useState(false)
  const [dateOfBirthInputKey, setDateOfBirthInputKey] = useState(0)

  // React Hook Form + Zod
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    reset: resetHookForm,
    formState: { errors },
  } = useForm<UserFormValues>({
    // No login to check (see hasNoLogin): the username and password are not saved.
    resolver: (values, context, options) =>
      zodResolver(userFormSchema)(
        values.hasNoLogin ? { ...values, username: 'none', password: '' } : values,
        context,
        options,
      ),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: {
      username: '',
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      password: '',
      dateOfJoining: todayYmdLocal(),
      employeeCode: '',
      gender: '',
      dateOfBirth: '',
      emergencyContact: '',
      bloodGroup: '',
      qualification: '',
      experience: '',
      address: '',
      selectedRoleCode: 'EMPLOYEE',
      selectedRoleName: '',
      selectedDepartmentLabel: '',
      selectedDepartmentId: '',
      selectedDesignationId: '',
      selectedAdminDepartmentId: '',
      selectedJobCategoryId: '',
      selectedManagerId: '',
      crmReportingToEmail: '',
      consultantFee: '',
      weekOffDays: [],
    },
  })

  const registerFiltered = (name: keyof UserFormValues, filter: (value: string) => string) => {
    const registration = register(name)
    return {
      ...registration,
      onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        e.target.value = filter(e.target.value)
        return registration.onChange(e)
      },
    }
  }

  const selectedRoleCode = useWatch({ control, name: 'selectedRoleCode' })
  const roleUpper = (selectedRoleCode || '').toUpperCase()
  const isAdminRole = ['SUPER_ADMIN', 'ADMIN'].includes(roleUpper)
  const isSuperAdminRole = roleUpper === 'SUPER_ADMIN'
  const isMedicalRole = ['DOCTOR', 'NURSE', 'CAREGIVER'].includes(roleUpper)
  const isDoctorRole = roleUpper === 'DOCTOR'
  const isNurseOrCaregiverRole = ['NURSE', 'CAREGIVER'].includes(roleUpper)
  const isCrmRole = roleUpper === 'CRM_USER'
  /** Operational Staff and Admins can be given a name of their own (e.g. Driver, Facility Head). */
  const isEmployeeRole = roleUpper === 'EMPLOYEE'
  const isPropertyAdminRole = roleUpper === 'ADMIN'
  /**
   * Operational Staff can hold more roles (one per department), and a Doctor or Nurse can also be
   * an Admin; every other role is held on its own.
   */
  const canHaveExtraRoles = extraRoleChoicesFor(roleUpper).length > 0

  const selectedDepartmentId = useWatch({ control, name: 'selectedDepartmentId' })
  const selectedDesignationId = useWatch({ control, name: 'selectedDesignationId' })
  const selectedAdminDepartmentId = useWatch({ control, name: 'selectedAdminDepartmentId' })
  const selectedJobCategoryId = useWatch({ control, name: 'selectedJobCategoryId' })
  const weekOffDays = useWatch({ control, name: 'weekOffDays' }) || []
  const selectedDepartment = departments.find((d) => d.id === selectedDepartmentId)
  /** Every role is outsourced: they do not use the staff app, so they need no login. */
  const hasNoLogin =
    isEmployeeRole &&
    canBeOutsourced(selectedDepartment) &&
    primaryOutsourced.isOutsourced &&
    extraRoles.every(
      (r) => canBeOutsourced(departments.find((d) => d.id === r.departmentId)) && r.outsourced.isOutsourced,
    ) &&
    keptRoles.every((r) => r.outsourced)

  const medDepartment = departments.find(
    (d) => (d.code || '').toUpperCase() === 'MED' || d.name.toLowerCase() === 'medical',
  )

  const crmDepartment = departments.find(
    (d) => (d.code || '').toUpperCase() === 'CRM' || d.name.toLowerCase() === 'crm',
  )

  /** Departments of the person's other roles: extra roles here and roles held at other properties. */
  const otherRoleDepartmentIds = [
    ...extraRoles.filter((r) => r.roleCode !== 'ADMIN').map((r) => r.departmentId),
    ...keptRoles.map((r) => r.departmentId || ''),
  ].filter(Boolean)

  const availableDepartments = isMedicalRole
    ? medDepartment
      ? [medDepartment]
      : []
    : isCrmRole
      ? crmDepartment
        ? [crmDepartment]
        : []
      : // Operational Staff: no Medical, no CRM, and no department without a workflow (those are for Admins only).
        departments.filter(
          (d) =>
            (d.code || '').toUpperCase() !== 'MED' &&
            d.name.toLowerCase() !== 'medical' &&
            (d.code || '').toUpperCase() !== 'CRM' &&
            d.name.toLowerCase() !== 'crm' &&
            !isAdminOnlyDepartment(d),
        )

  // CRM job categories + Reporting To always come live from Rely CRM (no local copy).
  const {
    data: crmOptions,
    isLoading: isLoadingCrmOptions,
    isError: isCrmOptionsError,
  } = useCrmUserOptionsQuery(editingUserId || paramId || undefined, isCrmRole)

  let availableJobCategories = selectedDepartment?.jobCategories || []
  if (isDoctorRole && medDepartment) {
    availableJobCategories = (medDepartment.jobCategories || []).filter(
      (jc) =>
        ['MED_INHOUSE', 'MED_VISITING'].includes((jc.code || '').toUpperCase()) ||
        ['inhouse', 'visiting'].includes(jc.name.toLowerCase()),
    )
  } else if (isNurseOrCaregiverRole && medDepartment) {
    availableJobCategories = (medDepartment.jobCategories || []).filter(
      (jc) => (jc.code || '').toUpperCase() === 'MED_INHOUSE' || jc.name.toLowerCase().includes('inhouse'),
    )
  } else if (isCrmRole) {
    // For a CRM user the job category value is the Rely CRM code, which Active stores as crmJobCategoryCode.
    availableJobCategories = (crmOptions?.jobCategories || []).map((jc) => ({
      id: jc.code,
      code: jc.code,
      name: jc.name,
      description: jc.description ?? null,
    }))
  }

  const selectedJobCategory = availableJobCategories.find((jc) => jc.id === selectedJobCategoryId)
  const selectedCrmJobCatOption = isCrmRole
    ? crmOptions?.jobCategories?.find((jc) => jc.code === selectedJobCategoryId)
    : undefined
  const requiresCrmReportingTo = Boolean(selectedCrmJobCatOption?.requiresReportingTo)
  // Who this job category may report to is decided by Rely CRM (reportingManagerEmails).
  const allowedCrmManagerEmails = new Set(selectedCrmJobCatOption?.reportingManagerEmails || [])
  const crmReportingManagers = (crmOptions?.reportingManagers || []).filter((mgr) =>
    allowedCrmManagerEmails.has(mgr.email),
  )
  const isLoadingCrmManagers = isCrmRole && isLoadingCrmOptions
  const selectedCrmReportingToEmail = useWatch({ control, name: 'crmReportingToEmail' })

  /** Departments in the Amenities flow (standard "Amenities" or custom ones using it). */
  const isAmenitiesDepartment = (id: string | null | undefined) => {
    const d = id ? departments.find((x) => x.id === id) : undefined
    return !!d && (d.flowCode || d.code || '').toUpperCase() === 'AMN'
  }
  /** The person's Amenities role in this form, if any (a person has at most one per workflow). */
  const amenitiesRole: { departmentId: string; propertyIds: string[]; label: string } | null = (() => {
    const scoped = isLocationScoped && selectedLocationId ? [selectedLocationId] : null
    if (isEmployeeRole && isAmenitiesDepartment(selectedDepartmentId)) {
      return {
        departmentId: selectedDepartmentId!,
        propertyIds: scoped || Array.from(selectedPropertyIds),
        label: selectedDepartment?.designations?.find((x) => x.id === selectedDesignationId)?.name || 'Amenities Staff',
      }
    }
    const extra = canHaveExtraRoles
      ? extraRoles.find((r) => r.roleCode === 'EMPLOYEE' && isAmenitiesDepartment(r.departmentId))
      : undefined
    return extra
      ? {
          departmentId: extra.departmentId,
          propertyIds: scoped || extra.locIds,
          label:
            departments
              .find((d) => d.id === extra.departmentId)
              ?.designations?.find((x) => x.id === extra.designationId)?.name || 'Amenities Staff',
        }
      : null
  })()
  /** Properties where the person is an Admin in this form: there they can report to a Super Admin or an Admin. */
  const adminPropertyIds = (() => {
    const scoped = isLocationScoped && selectedLocationId ? [selectedLocationId] : null
    const ids = new Set<string>()
    if (isPropertyAdminRole) for (const id of scoped || selectedPropertyIds) ids.add(id)
    if (canHaveExtraRoles) {
      for (const r of extraRoles) {
        if (r.roleCode === 'ADMIN') for (const id of scoped || r.locIds) ids.add(id)
      }
    }
    return Array.from(ids)
  })()
  /** An Admin who is also a Doctor: the Doctor is one of the extra roles. */
  const extraDoctor = extraRoles.find((r) => r.roleCode === 'DOCTOR')
  const isVisitingCategoryId = (id: string | undefined) => {
    const jc = medDepartment?.jobCategories?.find((c) => c.id === id)
    return !!jc && ((jc.code || '').toUpperCase() === 'MED_VISITING' || jc.name.toLowerCase().includes('visiting'))
  }
  const needsDoctorDetails = isDoctorRole || !!extraDoctor
  const isVisitingJobCategory =
    isDoctorRole &&
    !!selectedJobCategory &&
    ((selectedJobCategory.code || '').toUpperCase() === 'MED_VISITING' ||
      selectedJobCategory.name.toLowerCase().includes('visiting'))

  useEffect(() => {
    const currentRoleUpper = (selectedRoleCode || '').toUpperCase()

    if (['SUPER_ADMIN', 'ADMIN'].includes(currentRoleUpper)) {
      if (selectedDepartmentId) setValue('selectedDepartmentId', '')
      if (selectedJobCategoryId) setValue('selectedJobCategoryId', '')
    } else if (['DOCTOR', 'NURSE', 'CAREGIVER'].includes(currentRoleUpper)) {
      if (medDepartment) {
        if (selectedDepartmentId !== medDepartment.id) {
          setValue('selectedDepartmentId', medDepartment.id)
        }

        const inhouseCat = medDepartment.jobCategories?.find(
          (jc) => (jc.code || '').toUpperCase() === 'MED_INHOUSE' || jc.name.toLowerCase().includes('inhouse'),
        )
        const visitingCat = medDepartment.jobCategories?.find(
          (jc) => (jc.code || '').toUpperCase() === 'MED_VISITING' || jc.name.toLowerCase().includes('visiting'),
        )

        if (currentRoleUpper === 'DOCTOR') {
          const isValidDocCat =
            selectedJobCategoryId && [inhouseCat?.id, visitingCat?.id].filter(Boolean).includes(selectedJobCategoryId)

          if (!isValidDocCat && inhouseCat) {
            setValue('selectedJobCategoryId', inhouseCat.id)
          }
        } else {
          // Nurse or Caregiver: ONLY Inhouse
          if (inhouseCat && selectedJobCategoryId !== inhouseCat.id) {
            setValue('selectedJobCategoryId', inhouseCat.id)
          }
        }
      }
    } else if (currentRoleUpper === 'CRM_USER') {
      const targetCrmDeptId = crmOptions?.departmentId || crmDepartment?.id
      if (targetCrmDeptId && selectedDepartmentId !== targetCrmDeptId) {
        setValue('selectedDepartmentId', targetCrmDeptId)
      }
      const crmJobCats = crmOptions?.jobCategories || []
      const validCrmCodes = new Set(crmJobCats.map((jc) => jc.code))
      // No default: the admin picks one of the job categories Rely CRM offers.
      if (crmJobCats.length > 0 && selectedJobCategoryId && !validCrmCodes.has(selectedJobCategoryId)) {
        setValue('selectedJobCategoryId', '')
      }
    } else {
      if (medDepartment && selectedDepartmentId === medDepartment.id) {
        setValue('selectedDepartmentId', '')
        setValue('selectedJobCategoryId', '')
      }
      const activeCrmDeptId = crmOptions?.departmentId || crmDepartment?.id
      if (activeCrmDeptId && selectedDepartmentId === activeCrmDeptId) {
        setValue('selectedDepartmentId', '')
        setValue('selectedJobCategoryId', '')
      }
    }
  }, [
    selectedRoleCode,
    medDepartment,
    crmDepartment,
    crmOptions,
    selectedDepartmentId,
    selectedJobCategoryId,
    setValue,
  ])

  useEffect(() => {
    if ((!isCrmRole || (selectedJobCategory && !requiresCrmReportingTo)) && selectedCrmReportingToEmail) {
      setValue('crmReportingToEmail', '')
    }
  }, [isCrmRole, selectedJobCategory, requiresCrmReportingTo, selectedCrmReportingToEmail, setValue])

  useEffect(() => {
    if (!needsDoctorDetails || specializations.length > 0) return
    let ignore = false
    const load = async () => {
      try {
        const data = await getSpecializationsAPI({ isActive: true })
        if (!ignore) setSpecializations(data)
      } catch {
        if (!ignore) notifyError('Could not load specializations')
      }
    }
    load()
    return () => {
      ignore = true
    }
  }, [needsDoctorDetails, specializations.length])

  const toggleSpecialization = (id: string) => {
    setSpecializationError(null)
    setSelectedSpecializationIds((prev) => {
      const next = prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
      setPrimarySpecializationId((currentPrimary) => {
        if (next.length === 0) return ''
        if (!currentPrimary || !next.includes(currentPrimary)) return next[0] as string
        return currentPrimary
      })
      return next
    })
  }

  /**
   * The department an Admin role's designation is picked from: its designation's, else (older roles
   * with a typed department name) the department of that name.
   */
  const adminDepartmentOf = (r: UserRoleSummary): string => {
    if ((r.roleCode || '').toUpperCase() !== 'ADMIN') return ''
    if (r.designation?.departmentId) return r.designation.departmentId
    const label = (r.departmentLabel || '').trim().toLowerCase()
    return (label && departments.find((d) => d.name.toLowerCase() === label)?.id) || ''
  }

  const populateFormForUser = (u: UserItem) => {
    setEditingUserId(u.id)
    setValue('username', (u.username || '').replace(/\s/g, '').slice(0, 30))
    setValue('firstName', lettersOnly(u.profile?.firstName || u.profile?.first_name || ''))
    setValue('lastName', lettersOnly(u.profile?.lastName || u.profile?.last_name || ''))
    setValue('email', u.email || '')
    setValue('phone', phoneDigitsOnly(u.phone || u.profile?.phone || ''))
    setValue('password', '')
    setValue(
      'dateOfJoining',
      (() => {
        const raw = String(u.profile?.dateOfJoining || u.profile?.date_of_joining || '').slice(0, 10)
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw) && raw <= todayYmdLocal()) return raw
        return todayYmdLocal()
      })(),
    )
    setValue('employeeCode', u.profile?.employeeCode || u.profile?.employee_code || '')
    setValue('gender', u.profile?.gender || '')
    const rawDob = u.profile?.dateOfBirth || u.profile?.date_of_birth || ''
    setValue(
      'dateOfBirth',
      (() => {
        const dob = rawDob ? String(rawDob).slice(0, 10) : ''
        if (/^\d{4}-\d{2}-\d{2}$/.test(dob) && dob <= todayYmdLocal()) return dob
        return ''
      })(),
    )
    setValue('emergencyContact', phoneDigitsOnly(u.profile?.emergencyContact || u.profile?.emergency_contact || ''))
    setValue('bloodGroup', u.profile?.bloodGroup || u.profile?.blood_group || '')
    setValue('qualification', u.profile?.qualification || '')
    setValue('experience', digitsOnly(u.profile?.experience || '', 2))
    setValue('address', u.profile?.address || '')
    const profileFee = u.profile?.consultantFee ?? u.profile?.consultant_fee
    setValue('consultantFee', profileFee != null && profileFee !== '' ? String(profileFee) : '')
    const rawWeekOffs = u.profile?.weekOffDays || u.profile?.week_off_days || []
    setValue(
      'weekOffDays',
      Array.isArray(rawWeekOffs)
        ? (rawWeekOffs.filter((d): d is WeekDay => WEEK_DAYS.includes(d as WeekDay)) as WeekDay[])
        : [],
    )
    const userLoc = (u.userLocations?.[0] || u.userRoles?.[0]) as Record<string, unknown> | undefined
    const userLocRole = userLoc?.role as { code?: string } | undefined
    // A CRM user holds no property locations: isCrmUser is their role.
    const firstRole = userLocRole?.code || (u.isCrmUser ? 'CRM_USER' : 'EMPLOYEE')
    const firstDept = (userLoc?.departmentId || userLoc?.department_id || '') as string
    const isCrmUserRecord = firstRole.toUpperCase() === 'CRM_USER'
    const firstJobCat =
      (isCrmUserRecord ? u.crmJobCategoryCode : null) ||
      ((userLoc?.jobCategoryId ||
        userLoc?.job_category_id ||
        (userLoc?.jobCategory as { id?: string } | undefined)?.id ||
        '') as string)
    // Reports to is per role (department) at each property: each row's own.
    const loadedReporting: Record<string, Record<string, string | null>> = {}
    for (const ul of (u.userLocations || []) as Array<Record<string, unknown>>) {
      const locId = (ul.locId || ul.loc_id || ul.locationId) as string | undefined
      const roleCode = String((ul.role as { code?: string } | undefined)?.code || '').toUpperCase()
      if (!locId || roleCode === 'SUPER_ADMIN') continue
      const key = roleCode === 'ADMIN' ? 'ADMIN' : ((ul.departmentId || ul.department_id) as string | undefined)
      if (!key) continue
      loadedReporting[key] = {
        ...(loadedReporting[key] || {}),
        [locId]: ((ul.managerId || ul.manager_id || (ul.manager as { id?: string } | undefined)?.id) ?? null) as
          string | null,
      }
    }
    setReporting(loadedReporting)
    const firstMgr = (u.userLocations
      ?.map(
        (ul: Record<string, unknown>) =>
          ul.managerId || ul.manager_id || (ul.manager as { id?: string } | undefined)?.id,
      )
      .find(Boolean) ||
      userLoc?.managerId ||
      userLoc?.manager_id ||
      (userLoc?.manager as { id?: string } | undefined)?.id ||
      '') as string
    const userSpecializations = ((u as unknown as { specializations?: Array<{ id: string; isPrimary?: boolean }> })
      .specializations || []) as Array<{ id: string; isPrimary?: boolean }>
    setSelectedSpecializationIds(userSpecializations.map((sp) => sp.id))
    setPrimarySpecializationId(userSpecializations.find((sp) => sp.isPrimary)?.id || userSpecializations[0]?.id || '')
    setSpecializationError(null)

    setValue('selectedRoleCode', firstRole)
    setValue('selectedDepartmentId', firstDept)
    setValue('selectedJobCategoryId', firstJobCat)
    setValue('selectedManagerId', firstMgr)
    setValue('crmReportingToEmail', u.crmReportingToEmail || '')

    setTimeout(() => {
      setValue('selectedJobCategoryId', firstJobCat)
    }, 100)

    const propIdList =
      u.assignedProperties
        ?.map((p: Record<string, unknown>) => p.id || p.propertyId || p.property_id || p.locationId || p.location_id)
        .filter((id): id is string => typeof id === 'string') || []
    const userLocIdList =
      u.userLocations
        ?.map(
          (ul: Record<string, unknown>) =>
            ul.locId ||
            ul.loc_id ||
            ul.locationId ||
            ul.location_id ||
            (ul.property as { id?: string } | undefined)?.id ||
            (ul.location as { id?: string } | undefined)?.id,
        )
        .filter((id): id is string => typeof id === 'string') || []
    const initialPropIds = Array.from(new Set([...propIdList, ...userLocIdList]))
    setSelectedPropertyIds(new Set(initialPropIds))

    // Roles: the first is edited in the form above (with its own properties), the rest as extras.
    setShowOutsourcedErrors(false)
    // Doctor/Nurse + Admin: either can be the main role; the server's order is kept.
    // On a property's screen only the roles held at that property are shown and edited.
    const allRoles = u.roles || []
    const scopeLoc = isLocationScoped ? selectedLocationId : null
    const hereRoles = scopeLoc ? allRoles.filter((r) => r.locIds.includes(scopeLoc)) : allRoles
    const userRoles = hereRoles.length > 0 ? hereRoles : allRoles
    const [primary, ...others] = userRoles
    setPrimaryOutsourced(toOutsourcedDraft(primary?.outsourced))
    if (primary) {
      setValue('selectedRoleCode', primary.roleCode || firstRole)
      setValue('selectedRoleName', primary.roleName || '')
      setValue('selectedDepartmentLabel', primary.departmentLabel || '')
      setValue('selectedDepartmentId', primary.departmentId || '')
      setValue('selectedJobCategoryId', primary.jobCategoryId || '')
      setValue('selectedDesignationId', primary.designationId || '')
      setValue('selectedAdminDepartmentId', adminDepartmentOf(primary))
      setPrimaryHeldDesignation(primary.designation || null)
      setTimeout(() => setValue('selectedJobCategoryId', primary.jobCategoryId || ''), 100)
      setPrimaryOriginalDeptId(primary.departmentId ?? null)
      if (primary.locIds.length > 0) setSelectedPropertyIds(new Set(primary.locIds))
    } else {
      setPrimaryOriginalDeptId(undefined)
    }
    const extraChoices = extraRoleChoicesFor(primary?.roleCode || '')
    const fits = (r: UserRoleSummary) => extraChoices.includes((r.roleCode || '').toUpperCase() as ExtraRoleCode)
    const drafts = others.filter(fits).map((r) =>
      newExtraRoleDraft({
        roleCode: (r.roleCode || 'EMPLOYEE').toUpperCase() as ExtraRoleCode,
        roleName: r.roleName || '',
        departmentLabel: r.departmentLabel || '',
        departmentId: r.departmentId || '',
        originalDepartmentId: r.departmentId ?? null,
        jobCategoryId: r.jobCategoryId || '',
        designationId: r.designationId || '',
        adminDepartmentId: adminDepartmentOf(r),
        heldDesignation: r.designation || null,
        outsourced: toOutsourcedDraft(r.outsourced),
        locIds: [...r.locIds],
      }),
    )
    setExtraRoles(drafts)
    setLoadedExtras(drafts)
    // Amenities Staff: the amenities their Amenities role looks after (at every property it covers).
    const amenitiesSummary = allRoles.find((r) => (r.department?.flowCode || '').toUpperCase() === 'AMN')
    setAmenityIds(amenitiesSummary?.amenityIds || [])
    setAmenityPropertyOf(
      Object.fromEntries((amenitiesSummary?.amenities || []).map((a) => [a.propertyAmenityId, a.locId])),
    )
    setAmenityError(null)
    // Roles held only at other properties (or not editable here) are kept as they are.
    setKeptRoles([...allRoles.filter((r) => !userRoles.includes(r)), ...others.filter((r) => !fits(r))])
    setExtraRoleErrors({})
  }

  useEffect(() => {
    if ((initialMode === 'edit' || paramId) && paramId) {
      // Prefer the dedicated by-id fetch so full profile fields are used (not a partial list row).
      const target = fetchedUser || users.find((u) => u.id === paramId)
      if (!target) return

      const hydratedFromDetail = Boolean(fetchedUser)
      const hydrateKey = hydratedFromDetail ? `${paramId}:detail` : `${paramId}:list`
      if (loadedUserId === hydrateKey || (loadedUserId === `${paramId}:detail` && !hydratedFromDetail)) {
        return
      }

      const timer = setTimeout(() => {
        populateFormForUser(target)
        setLoadedUserId(hydrateKey)
      }, 0)
      return () => clearTimeout(timer)
    } else if (!paramId && loadedUserId !== null) {
      const timer = setTimeout(() => setLoadedUserId(null), 0)
      return () => clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMode, paramId, fetchedUser, users, loadedUserId])

  useEffect(() => {
    if (!editingUserId && !paramId && isLocationScoped && selectedLocationId && selectedPropertyIds.size === 0) {
      const timer = setTimeout(() => {
        setSelectedPropertyIds(new Set([selectedLocationId]))
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [isLocationScoped, selectedLocationId, editingUserId, paramId, selectedPropertyIds.size])

  const resetForm = () => {
    setEditingUserId(null)
    setLoadedUserId(null)
    resetHookForm()
    if (departments.length > 0) setValue('selectedDepartmentId', departments[0].id)
    setValue('selectedJobCategoryId', '')
    setValue('selectedManagerId', '')
    setValue('crmReportingToEmail', '')
    setCredentialsUnlocked(false)
    setReporting({})
    setPrimaryHeldDesignation(null)
    setExtraRoles([])
    setExtraRoleErrors({})
    setPrimaryOutsourced(IN_HOUSE_DRAFT)
    setShowOutsourcedErrors(false)
    setPrimaryOriginalDeptId(undefined)
    setKeptRoles([])
    setLoadedExtras([])
    if (selectedLocationId) {
      setSelectedPropertyIds(new Set([selectedLocationId]))
    } else {
      setSelectedPropertyIds(new Set())
    }
    setErrorMsg(null)
    setPropertySelectionError(null)
  }

  // Properties of the role above (the person's main role). Anyone may work at several properties.
  const setPrimaryProperties = (ids: string[]) => {
    setSelectedPropertyIds(new Set(ids))
    setPropertySelectionError(ids.length === 0 ? 'At least one property location is mandatory.' : null)
  }

  /** "Use these for all roles": every role of the person gets exactly these properties. */
  const applyPropertiesToAllRoles = (ids: string[]) => {
    if (ids.length === 0) return
    setPrimaryProperties(ids)
    setExtraRoles((prev) => prev.map((r) => ({ ...r, locIds: [...ids] })))
    setExtraRoleErrors({})
    notifySuccess(
      `Same ${ids.length} propert${ids.length === 1 ? 'y' : 'ies'} set for all ${extraRoles.length + 1} roles`,
    )
  }

  const onSubmit = async (values: UserFormValues) => {
    setErrorMsg(null)

    const propertyIdsToSave = Array.from(selectedPropertyIds)
    const isSuperAdminSubmission = (values.selectedRoleCode || '').toUpperCase() === 'SUPER_ADMIN'
    // A CRM user works only in Rely CRM and is assigned no property.
    const needsProperty = !isSuperAdminSubmission && !isCrmRole
    const isEditSubmission = initialMode === 'edit' || !!editingUserId || !!paramId

    if (isSuperAdminSubmission && !isEditSubmission && !values.password) {
      const msg = 'Set a password so the Super Admin can log in.'
      setError('password', { type: 'manual', message: msg })
      setErrorMsg(msg)
      notifyError('Validation Error', msg)
      return
    }

    if (needsProperty && propertyIdsToSave.length === 0) {
      const msg = 'At least one property location is mandatory.'
      setErrorMsg(msg)
      setPropertySelectionError(msg)
      notifyError('Validation Error', msg)
      return
    }

    setPropertySelectionError(null)

    const submitRoleUpper = (values.selectedRoleCode || '').toUpperCase()
    const extrasToSave = extraRoleChoicesFor(submitRoleUpper).length > 0 ? extraRoles : []
    const extraDoctorToSave = extrasToSave.find((r) => r.roleCode === 'DOCTOR')
    const isDoctorSubmission = submitRoleUpper === 'DOCTOR' || !!extraDoctorToSave
    if (isDoctorSubmission && selectedSpecializationIds.length === 0) {
      const msg = 'Select at least one specialization for a Doctor.'
      setSpecializationError(msg)
      setErrorMsg(msg)
      notifyError('Validation Error', msg)
      return
    }
    setSpecializationError(null)

    const submitJobCat = availableJobCategories.find((jc) => jc.id === values.selectedJobCategoryId)
    const submitCrmJobCatOption = isCrmRole
      ? crmOptions?.jobCategories?.find((jc) => jc.code === values.selectedJobCategoryId)
      : undefined
    if (isCrmRole && !submitCrmJobCatOption) {
      const msg = isCrmOptionsError
        ? 'Rely CRM is not reachable, so CRM job categories cannot be loaded. Please try again.'
        : 'Select a CRM job category.'
      setError('selectedJobCategoryId', { type: 'manual', message: msg })
      setErrorMsg(msg)
      notifyError('Validation Error', msg)
      return
    }
    const submitRequiresCrmReporting = Boolean(submitCrmJobCatOption?.requiresReportingTo)
    const matchedCrmManager = submitRequiresCrmReporting
      ? crmReportingManagers.find((m) => m.email === values.crmReportingToEmail)
      : undefined
    if (submitRequiresCrmReporting && !matchedCrmManager) {
      const msg = 'Reporting To manager is required for the selected CRM job category.'
      setError('crmReportingToEmail', { type: 'manual', message: msg })
      setErrorMsg(msg)
      notifyError('Validation Error', msg)
      return
    }
    const isVisitingSubmission = extraDoctorToSave
      ? isVisitingCategoryId(extraDoctorToSave.jobCategoryId)
      : submitRoleUpper === 'DOCTOR' &&
        !!submitJobCat &&
        ((submitJobCat.code || '').toUpperCase() === 'MED_VISITING' ||
          submitJobCat.name.toLowerCase().includes('visiting'))
    const parsedConsultantFee =
      values.consultantFee != null && values.consultantFee !== '' ? Number(values.consultantFee) : NaN
    if (isVisitingSubmission && (!Number.isFinite(parsedConsultantFee) || parsedConsultantFee <= 0)) {
      const msg = 'Consultant fee is required for Visiting doctors'
      setError('consultantFee', { type: 'manual', message: msg })
      setErrorMsg(msg)
      notifyError('Validation Error', msg)
      return
    }

    const isAdminSubmission = ['SUPER_ADMIN', 'ADMIN'].includes(submitRoleUpper)
    const submitDepartment = departments.find((d) => d.id === values.selectedDepartmentId)
    if (submitRoleUpper === 'EMPLOYEE' && canBeOutsourced(submitDepartment)) {
      const problem = Object.values(outsourcedErrors(primaryOutsourced))[0]
      setShowOutsourcedErrors(!!problem)
      if (problem) {
        setErrorMsg(problem)
        notifyError('Validation Error', problem)
        return
      }
    }
    const extraErrors = validateExtraRoles({
      drafts: extrasToSave,
      primaryRoleCode: submitRoleUpper,
      primaryDepartmentId: values.selectedDepartmentId || '',
      primaryDesignationId: values.selectedDesignationId || '',
      primaryLocIds: Array.from(selectedPropertyIds),
      requireProperties: !isLocationScoped,
      otherRoles: keptRoles,
      departments,
    })
    setExtraRoleErrors(extraErrors)
    const firstExtraError = Object.values(extraErrors)[0]
    if (firstExtraError) {
      setErrorMsg(firstExtraError)
      notifyError('Validation Error', firstExtraError)
      return
    }

    /**
     * Location screens: add back the roles not shown here. A role removed here stays at its other
     * properties; a role added here that the person holds elsewhere gets this property added.
     */
    type RolePayload = {
      roleCode: string
      roleName: string | null
      departmentLabel: string | null
      departmentId: string | null
      originalDepartmentId?: string | null
      jobCategoryId: string | null
      designationId: string | null
      /** Sent back unchanged (not shown here): may still lack a designation. */
      keepDesignation?: boolean
      /** R&M and Concierge staff: null = in-house, left out = as it is. */
      outsourced?: OutsourcedInput | null | undefined
      locIds: string[]
    }
    const outsourcedOf = (code: string, departmentId: string | null | undefined, draft: OutsourcedDraft) =>
      code === 'EMPLOYEE'
        ? toOutsourcedInput(
            draft,
            departments.find((d) => d.id === departmentId),
          )
        : undefined
    /** Operational Staff and Admins hold a designation; other roles have none. */
    const designationOf = (code: string, id?: string | null) =>
      ['EMPLOYEE', 'ADMIN'].includes(code.toUpperCase()) ? id || null : null
    /** Operational Staff and Admins keep their own name; other roles have none. */
    const nameOf = (code: string, name?: string | null) =>
      ['EMPLOYEE', 'ADMIN'].includes(code.toUpperCase()) ? name?.trim() || null : null
    /** Admins have a free-text department; Operational Staff pick a department (custom ones in Global Settings). */
    const labelOf = (code: string, label?: string | null) =>
      code.toUpperCase() === 'ADMIN' ? label?.trim() || null : null
    const mergeKeptRoles = (list: RolePayload[]) => {
      const scopeLoc = isLocationScoped ? selectedLocationId : null
      if (!scopeLoc) return
      const kept: RolePayload[] = keptRoles.map((r) => ({
        roleCode: (r.roleCode || '').toUpperCase(),
        roleName: r.roleName,
        departmentLabel: r.departmentLabel ?? null,
        departmentId: r.departmentId,
        originalDepartmentId: r.departmentId ?? null,
        jobCategoryId: r.jobCategoryId,
        designationId: r.designationId ?? null,
        keepDesignation: true,
        locIds: [...r.locIds],
      }))
      const stillHere = new Set(extrasToSave.map((d) => d.key))
      for (const d of loadedExtras) {
        if (stillHere.has(d.key)) continue
        const rest = d.locIds.filter((id) => id !== scopeLoc)
        if (rest.length === 0) continue
        kept.push({
          roleCode: d.roleCode,
          roleName: nameOf(d.roleCode, d.roleName),
          departmentLabel: labelOf(d.roleCode, d.departmentLabel),
          departmentId: d.roleCode === 'ADMIN' ? null : d.departmentId || null,
          originalDepartmentId: d.originalDepartmentId ?? null,
          jobCategoryId: d.roleCode === 'ADMIN' ? null : d.jobCategoryId || null,
          designationId: designationOf(d.roleCode, d.designationId),
          keepDesignation: true,
          locIds: rest,
        })
      }
      // Staff roles are told apart by department; Admin roles (no department) by designation.
      const sameRole = (a: RolePayload, b: RolePayload) =>
        a.roleCode === b.roleCode &&
        (a.departmentId || '') === (b.departmentId || '') &&
        (a.roleCode !== 'ADMIN' || !a.designationId || !b.designationId || a.designationId === b.designationId)
      for (let i = list.length - 1; i >= 0; i--) {
        const r = list[i]!
        if (r.originalDepartmentId !== undefined) continue
        const match = kept.find((k) => sameRole(k, r))
        if (match) {
          match.locIds = Array.from(new Set([...match.locIds, ...r.locIds]))
          // The designation chosen here applies to the whole role.
          if (r.designationId) {
            match.designationId = r.designationId
            match.keepDesignation = false
          }
          // So does Outsourced; the In-house a new role starts with leaves the role as it is.
          if (r.outsourced) match.outsourced = r.outsourced
          list.splice(i, 1)
        }
      }
      list.push(...kept)
    }

    // Every role with its own properties: the role above first, then the additional ones.
    // Super admins and CRM users are sent as a single role (roleCode): neither has per-role properties.
    const rolesPayload: RolePayload[] | undefined =
      isSuperAdminSubmission || isCrmRole
        ? undefined
        : [
            {
              roleCode: submitRoleUpper,
              roleName: nameOf(submitRoleUpper, values.selectedRoleName),
              departmentLabel: labelOf(submitRoleUpper, values.selectedDepartmentLabel),
              departmentId: isAdminSubmission ? null : values.selectedDepartmentId || null,
              ...(primaryOriginalDeptId !== undefined ? { originalDepartmentId: primaryOriginalDeptId } : {}),
              jobCategoryId: isAdminSubmission ? null : values.selectedJobCategoryId || null,
              designationId: designationOf(submitRoleUpper, values.selectedDesignationId),
              outsourced: outsourcedOf(submitRoleUpper, values.selectedDepartmentId, primaryOutsourced),
              locIds: propertyIdsToSave,
            },
            ...extrasToSave.map((r) => ({
              roleCode: r.roleCode,
              roleName: nameOf(r.roleCode, r.roleName),
              // An Admin has a free-text department only (no department or job category).
              departmentLabel: labelOf(r.roleCode, r.departmentLabel),
              departmentId: r.roleCode === 'ADMIN' ? null : r.departmentId || null,
              ...(r.originalDepartmentId !== undefined ? { originalDepartmentId: r.originalDepartmentId } : {}),
              jobCategoryId: r.roleCode === 'ADMIN' ? null : r.jobCategoryId || null,
              designationId: designationOf(r.roleCode, r.designationId),
              outsourced: outsourcedOf(r.roleCode, r.departmentId, r.outsourced),
              // On a property's screen a role added here is held at this property only.
              locIds:
                isLocationScoped && r.originalDepartmentId === undefined
                  ? selectedLocationId
                    ? [selectedLocationId]
                    : []
                  : r.locIds,
            })),
          ]
    if (rolesPayload) mergeKeptRoles(rolesPayload)

    // Amenities Staff: send the amenities of the Amenities role, at the properties it keeps.
    const amenityRolePayload = amenitiesRole
      ? rolesPayload?.find((r) => r.departmentId === amenitiesRole.departmentId)
      : undefined
    if (amenityRolePayload) {
      const ids = amenityIds.filter((id) => {
        const pid = amenityPropertyOf[id]
        return !pid || amenityRolePayload.locIds.includes(pid)
      })
      if (ids.length === 0) {
        const msg = `Choose at least one amenity for ${amenitiesRole!.label}.`
        setAmenityError(msg)
        setErrorMsg(msg)
        notifyError('Validation Error', msg)
        return
      }
      setAmenityError(null)
      ;(amenityRolePayload as RolePayload & { amenityIds?: string[] }).amenityIds = ids
    }

    try {
      const payload = {
        username: hasNoLogin ? undefined : values.username?.trim() || undefined,
        first_name: values.firstName,
        last_name: values.lastName,
        email: values.email,
        phone: values.phone,
        password: hasNoLogin ? undefined : values.password || undefined,
        employeeCode: values.employeeCode?.trim() || undefined,
        dateOfJoining: values.dateOfJoining || (new Date().toISOString().split('T')[0] as string),
        gender: values.gender || undefined,
        date_of_birth: values.dateOfBirth || undefined,
        emergency_contact: values.emergencyContact || undefined,
        blood_group: values.bloodGroup || undefined,
        qualification: values.qualification || undefined,
        experience: values.experience || undefined,
        address: values.address || undefined,
        weekOffDays: values.weekOffDays?.length ? values.weekOffDays : null,
        // Super admins are sent as a single role; the server gives them every property. CRM users get none.
        roleCode: isSuperAdminSubmission || isCrmRole ? values.selectedRoleCode : undefined,
        roles: rolesPayload,
        // Reports to, per role (department) at each property it covers, as chosen in each role's card.
        // CRM users report to their Rely CRM manager instead.
        reportsTo: isSuperAdminSubmission || isCrmRole ? undefined : reportsToPayload(rolesPayload),
        // CRM users: Rely CRM job category code + Reporting To (the manager's email).
        ...(isCrmRole
          ? {
              crmJobCategoryCode: submitCrmJobCatOption?.code ?? null,
              crmReportingToEmail: submitRequiresCrmReporting ? matchedCrmManager?.email || null : null,
            }
          : {}),
        consultantFee: isVisitingSubmission ? parsedConsultantFee : null,
        // Doctors carry their specializations in the same request.
        ...(isDoctorSubmission
          ? {
              specializationIds: selectedSpecializationIds,
              primarySpecializationId: primarySpecializationId || selectedSpecializationIds[0],
            }
          : {}),
      }

      const isEditMode = initialMode === 'edit' || !!editingUserId || !!paramId
      const targetId = editingUserId || paramId

      if (isEditMode && targetId) {
        await updateUserMutation.mutateAsync({ id: targetId, payload })
        notifySuccess(`Employee ${values.firstName} updated successfully!`)
      } else {
        const created = await createUserMutation.mutateAsync(payload)
        // A new Admin's access is decided next, on their permissions screen.
        if (submitRoleUpper === 'ADMIN' && !isLocationScoped && created?.id) {
          notifySuccess(`Admin ${values.firstName} created. Now choose what they can access.`)
          resetForm()
          navigate(`/global-settings/permissions/${created.id}`)
          return
        }
        notifySuccess(`Employee ${values.firstName} created successfully!`)
      }

      resetForm()
      navigate(isLocationScoped ? '/admin/employees' : '/global-settings/users')
    } catch (err: unknown) {
      const apiErr = err as {
        response?: {
          data?: {
            message?: string
            details?: {
              blockingShifts?: Array<{
                roleLabel: string
                locationName: string
                shiftName: string
                startDate: string
                endDate: string
              }>
            }
          }
        }
      }
      const apiMsg = apiErr?.response?.data?.message
      // Removing a role or property that still has shifts for that role: list them.
      const blocking = apiErr?.response?.data?.details?.blockingShifts || []
      const blockingText = blocking.length
        ? ` ${blocking
            .slice(0, 5)
            .map((b) => `${b.roleLabel} at ${b.locationName}: ${b.shiftName} (${b.startDate} to ${b.endDate})`)
            .join('; ')}${blocking.length > 5 ? `; and ${blocking.length - 5} more` : ''}.`
        : ''
      const message = (apiMsg || (err instanceof Error ? err.message : 'Failed to save user.')) + blockingText
      setErrorMsg(message)
      if (apiMsg && apiMsg.toLowerCase().includes('username')) {
        setError('username', { type: 'manual', message: apiMsg })
      }
      notifyError('Failed to Save User', message)
    }
  }

  // If mode is permissions, render Role & Module Permissions screen directly
  if (initialMode === 'permissions' || paramUserId) {
    return (
      <div className="space-y-4 pb-10">
        <div>
          <BackButton onClick={() => navigate('/global-settings/users')}>Back to Employee Directory</BackButton>
        </div>

        <RoleModuleManagement onClose={() => navigate('/global-settings/users')} />
      </div>
    )
  }

  // If loading user data in edit mode, show PageLoader
  if ((initialMode === 'edit' || paramId) && paramId && isLoadingUser && !fetchedUser) {
    return <PageLoader isVisible={true} message="Loading..." />
  }

  /** Fields only a Doctor has: consultant fee (Visiting) and specializations. */
  const renderDoctorDetails = (visiting: boolean) => (
    <>
      {visiting && (
        <div className="max-w-xs">
          <Input
            id="consultant-fee-input"
            label="Consultant Fee *"
            required
            type="number"
            min="0"
            step="0.01"
            placeholder="Enter consultant fee"
            {...register('consultantFee')}
            error={errors.consultantFee?.message}
          />
        </div>
      )}

      {
        <div className="mt-5">
          <span className="block text-xs font-semibold text-gray-700 mb-1.5">
            Specializations <span className="text-red-500 font-bold">*</span>
          </span>
          <p className="text-[11px] text-gray-500 mb-2.5">
            Used to match this doctor to residents and appointment slots. Manage the list in Global Settings → Doctor
            Specializations.
          </p>

          {specializations.length === 0 ? (
            <p className="text-xs text-gray-500 italic">No active specializations available.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {specializations.map((sp) => {
                const selected = selectedSpecializationIds.includes(sp.id)
                return (
                  <Button
                    variant="ghost"
                    type="button"
                    key={sp.id}
                    onClick={() => toggleSpecialization(sp.id)}
                    className={`h-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#005390] border-[#005390] text-white hover:bg-[#005390] hover:text-white'
                        : 'bg-white border-gray-200 text-gray-700 hover:border-[#005390] hover:bg-white'
                    }`}
                  >
                    <Stethoscope className="w-3.5 h-3.5" />
                    {sp.name}
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </Button>
                )
              })}
            </div>
          )}

          {selectedSpecializationIds.length > 1 && (
            <div className="mt-3 max-w-xs">
              <Label
                htmlFor="primary-specialization-select"
                className="block text-xs font-semibold text-gray-700 mb-1.5"
              >
                Primary Specialization
              </Label>
              <Select value={primarySpecializationId} onValueChange={(val) => setPrimarySpecializationId(val)}>
                <SelectTrigger
                  id="primary-specialization-select"
                  className="w-full rounded-xl border border-gray-200 bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto"
                >
                  <SelectValue placeholder="Primary Specialization" />
                </SelectTrigger>
                <SelectContent>
                  {selectedSpecializationIds.map((id) => (
                    <SelectItem key={id} value={id}>
                      {specializations.find((sp) => sp.id === id)?.name || id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {specializationError && <p className="mt-1.5 text-xs font-semibold text-red-500">{specializationError}</p>}
        </div>
      }
    </>
  )

  // CRM users are added and edited only from the global settings employee directory.
  if (isLocationScoped && paramId && fetchedUser?.isCrmUser) {
    return (
      <div className="space-y-4 pb-10">
        <div>
          <BackButton onClick={() => navigate('/admin/employees')}>Back to Employee Directory</BackButton>
        </div>
        <Card className="gap-0 rounded-3xl border border-sky-100 bg-sky-50/60 p-6 shadow-lg space-y-2">
          <CardTitle className="text-base font-bold text-gray-900">CRM users are managed globally</CardTitle>
          <CardDescription className="text-xs text-gray-600">
            CRM users can be added or edited only from Global Settings &gt; Employee Directory.
          </CardDescription>
          {isCallerSuperAdmin && (
            <div className="pt-2">
              <Button
                type="button"
                size="sm"
                className="rounded-xl text-xs"
                onClick={() => navigate(`/global-settings/edit-user/${paramId}`)}
              >
                Edit in Global Settings
              </Button>
            </div>
          )}
        </Card>
      </div>
    )
  }

  // If mode is create or edit, render FULL PAGE form view directly
  if (initialMode === 'create' || initialMode === 'edit' || paramId) {
    const isEditMode = initialMode === 'edit' || !!editingUserId || !!paramId
    const isSubmitting =
      createUserMutation.isPending || updateUserMutation.isPending || updateUserPropertiesMutation.isPending

    return (
      <div className="space-y-4 pb-12">
        {/* Back Button */}
        <div>
          <BackButton
            onClick={() => {
              resetForm()
              navigate(isLocationScoped ? '/admin/employees' : '/global-settings/users')
            }}
          >
            {isLocationScoped ? 'Back to Employee Directory' : 'Back to User Management'}
          </BackButton>
        </div>

        {/* Page Header */}
        <Card className="gap-0 rounded-3xl border border-white/60 bg-white/80 p-6 shadow-xl backdrop-blur-xl">
          <CardHeader className="p-0 flex flex-row items-center gap-3.5">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-[#005390]/10 text-[#005390] shadow-xs">
              <UserPlus className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-2xl font-bold text-gray-900 md:text-3xl">
                {isEditMode
                  ? isLocationScoped
                    ? 'Edit Employee Profile'
                    : 'Edit Employee & Assign Properties'
                  : isLocationScoped
                    ? 'Add New Employee'
                    : 'Create Employee & Assign Properties'}
              </CardTitle>
              <CardDescription className="text-xs text-gray-500 mt-0.5">
                {isEditMode
                  ? isLocationScoped
                    ? 'Update staff profile details and role.'
                    : 'Update staff member profile details, authorization role, operational department, and property locations.'
                  : isLocationScoped
                    ? 'Add a new staff member account.'
                    : 'Add a new staff member account, assign system authorization role, operational department, credentials, and property locations.'}
              </CardDescription>
            </div>
          </CardHeader>
        </Card>

        {/* Full Page Form Container (React Hook Form + Zod) */}
        <form
          onSubmit={(e) => {
            setValue('hasNoLogin', hasNoLogin)
            return handleSubmit(onSubmit)(e)
          }}
          className="space-y-6"
          autoComplete="off"
          noValidate
        >
          {errorMsg && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-700 font-bold flex items-center gap-2 shadow-xs">
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section 1: Personal Details */}
          <Card className="gap-0 rounded-3xl border border-white/60 bg-white/80 p-6 shadow-lg backdrop-blur-xl space-y-5">
            <CardHeader className="p-0 border-b border-gray-100 pb-3">
              <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                <User className="w-5 h-5 text-[#005390]" />
                Personal & Employee Profile
              </CardTitle>
            </CardHeader>

            <CardContent className="p-0 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Input
                  label="First Name"
                  required
                  {...registerFiltered('firstName', lettersOnly)}
                  error={errors.firstName?.message}
                  placeholder="e.g. Ravi"
                  maxLength={50}
                  autoComplete="given-name"
                />
                <Input
                  label="Last Name *"
                  required
                  {...registerFiltered('lastName', lettersOnly)}
                  error={errors.lastName?.message}
                  placeholder="e.g. Kumar"
                  maxLength={50}
                  autoComplete="family-name"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Input
                  label="Email Address"
                  required
                  type="email"
                  {...register('email')}
                  error={errors.email?.message}
                  placeholder="admin.hyd@rely.com"
                  icon={<Mail className="h-4 w-4 text-gray-400" />}
                  autoComplete="email"
                />
                <Input
                  label="Phone Number"
                  required
                  {...registerFiltered('phone', phoneDigitsOnly)}
                  error={errors.phone?.message}
                  placeholder="9876543210"
                  icon={<Phone className="h-4 w-4 text-gray-400" />}
                  inputMode="numeric"
                  maxLength={10}
                  autoComplete="tel"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Input
                  label="Date of Joining"
                  required
                  type="date"
                  max={todayYmdLocal()}
                  {...register('dateOfJoining', {
                    onChange: (e) => {
                      const el = e.target as HTMLInputElement
                      const today = todayYmdLocal()
                      if (el.validity.rangeOverflow || el.validity.badInput || (el.value && el.value > today)) {
                        el.value = today
                        setValue('dateOfJoining', today, { shouldValidate: true })
                      }
                    },
                  })}
                  error={errors.dateOfJoining?.message}
                />
                <div>
                  <Label htmlFor="gender-select" className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Gender
                  </Label>
                  <Controller
                    control={control}
                    name="gender"
                    render={({ field }) => (
                      <Select value={field.value || undefined} onValueChange={(val) => field.onChange(val || '')}>
                        <SelectTrigger
                          id="gender-select"
                          className={`w-full rounded-xl border ${errors.gender?.message ? 'border-red-500' : 'border-gray-200'} bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto`}
                        >
                          <SelectValue placeholder="Select Gender" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="MALE">Male</SelectItem>
                          <SelectItem value="FEMALE">Female</SelectItem>
                          <SelectItem value="OTHER">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errors.gender?.message && (
                    <p className="mt-1 text-xs font-semibold text-red-500">{errors.gender.message}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Controller
                  name="dateOfBirth"
                  control={control}
                  render={({ field }) => {
                    const applyDobValue = (el: HTMLInputElement, mode: 'change' | 'blur') => {
                      // While the user is mid-edit, native date inputs can briefly report an empty
                      // value — keep the last committed form value instead of wiping it.
                      if (mode === 'change' && !el.value && !el.validity.rangeOverflow) {
                        return
                      }

                      const { value: next, rejected } = sanitizePastDateOrEmpty(el, mode)
                      field.onChange(next)
                      // Native date inputs keep a typed future year in the UI while focused;
                      // remount to force a clean empty display when rejected.
                      if (rejected) {
                        setDateOfBirthInputKey((k) => k + 1)
                      }
                    }

                    return (
                      <Input
                        key={dateOfBirthInputKey}
                        label="Date of Birth"
                        type="date"
                        name={field.name}
                        ref={field.ref}
                        value={field.value || ''}
                        min="1900-01-01"
                        max={todayYmdLocal()}
                        onChange={(e) => {
                          applyDobValue(e.currentTarget as HTMLInputElement, 'change')
                        }}
                        onBlur={(e) => {
                          applyDobValue(e.currentTarget as HTMLInputElement, 'blur')
                          field.onBlur()
                        }}
                        error={errors.dateOfBirth?.message}
                      />
                    )
                  }}
                />
                <Input
                  label="Emergency Contact"
                  {...registerFiltered('emergencyContact', phoneDigitsOnly)}
                  error={errors.emergencyContact?.message}
                  placeholder="9876500000"
                  icon={<Phone className="h-4 w-4 text-gray-400" />}
                  inputMode="numeric"
                  maxLength={10}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <Label htmlFor="bloodgroup-select" className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Blood Group
                  </Label>
                  <Controller
                    control={control}
                    name="bloodGroup"
                    render={({ field }) => (
                      <Select value={field.value || undefined} onValueChange={(val) => field.onChange(val || '')}>
                        <SelectTrigger
                          id="bloodgroup-select"
                          className={`w-full rounded-xl border ${errors.bloodGroup?.message ? 'border-red-500' : 'border-gray-200'} bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto`}
                        >
                          <SelectValue placeholder="Select Blood Group" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="A+">A+</SelectItem>
                          <SelectItem value="A-">A-</SelectItem>
                          <SelectItem value="B+">B+</SelectItem>
                          <SelectItem value="B-">B-</SelectItem>
                          <SelectItem value="O+">O+</SelectItem>
                          <SelectItem value="O-">O-</SelectItem>
                          <SelectItem value="AB+">AB+</SelectItem>
                          <SelectItem value="AB-">AB-</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errors.bloodGroup?.message && (
                    <p className="mt-1 text-xs font-semibold text-red-500">{errors.bloodGroup.message}</p>
                  )}
                </div>
                <Input
                  label="Qualification"
                  {...register('qualification')}
                  error={errors.qualification?.message}
                  placeholder="e.g. B.Sc Nursing, MBBS, MBA"
                  maxLength={150}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Input
                  label="Experience (Years)"
                  {...registerFiltered('experience', (value) => digitsOnly(value, 2))}
                  error={errors.experience?.message}
                  placeholder="e.g. 5"
                  inputMode="numeric"
                  maxLength={2}
                />
              </div>

              <div>
                <Input
                  label="Residential Address"
                  type="textarea"
                  rows={2}
                  {...register('address')}
                  error={errors.address?.message}
                  placeholder="Enter full residential address..."
                  maxLength={500}
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-gray-700">Weekoff days</span>
                <div className="flex flex-wrap gap-2">
                  {WEEK_DAYS.map((day) => (
                    <Label
                      key={day}
                      className="flex items-center gap-1.5 text-xs capitalize border rounded px-2 py-1 cursor-pointer"
                    >
                      <Checkbox
                        checked={weekOffDays.includes(day)}
                        onCheckedChange={() => {
                          const next = weekOffDays.includes(day)
                            ? weekOffDays.filter((d) => d !== day)
                            : [...weekOffDays, day]
                          setValue('weekOffDays', next, { shouldValidate: true })
                        }}
                      />
                      {day.slice(0, 3)}
                    </Label>
                  ))}
                </div>
                {errors.weekOffDays && (
                  <p className="text-xs font-semibold text-red-500">{errors.weekOffDays.message}</p>
                )}
                <p className="text-xs text-gray-500">
                  Select fixed weekly offs for this employee. Roster cannot be created on these days.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Section 2: Role & Department Assignment */}
          <Card className="gap-0 rounded-3xl border border-white/60 bg-white/80 p-6 shadow-lg backdrop-blur-xl space-y-5">
            <CardHeader className="p-0 border-b border-gray-100 pb-3">
              <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#005390]" />
                Role & Operational Department
              </CardTitle>
            </CardHeader>

            <CardContent className="p-0 space-y-4">
              <div>
                <Label htmlFor="role-select-page" className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Assigned System Role <span className="text-red-500 font-bold">*</span>
                </Label>
                <Controller
                  control={control}
                  name="selectedRoleCode"
                  render={({ field }) => (
                    <Select
                      value={field.value || undefined}
                      onValueChange={(val) => {
                        const next = (val || '').toUpperCase()
                        // The additional roles must suit the new role (see extraRoleChoicesFor).
                        if (extraRoles.length > 0 && !extrasFitRole(extraRoles, next)) {
                          const ok = window.confirm(
                            `This role can't keep the additional role(s) added below. Remove the ${extraRoles.length} additional role(s)?`,
                          )
                          if (!ok) return
                          setExtraRoles([])
                          setExtraRoleErrors({})
                        }
                        // A designation (and an Admin's department) belongs to the role it was chosen for.
                        if (next !== roleUpper) {
                          setValue('selectedRoleName', '')
                          setValue('selectedDepartmentLabel', '')
                          setValue('selectedDesignationId', '')
                          setValue('selectedAdminDepartmentId', '')
                        }
                        field.onChange(val || '')
                      }}
                      disabled={isEditingSeededSuperAdmin}
                    >
                      <SelectTrigger
                        id="role-select-page"
                        className={`w-full rounded-xl border ${errors.selectedRoleCode?.message ? 'border-red-500' : 'border-gray-200'} bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto`}
                      >
                        <SelectValue placeholder="Select Role" />
                      </SelectTrigger>
                      <SelectContent>
                        {roles
                          .filter((r) => {
                            const code = (r.code || '').toUpperCase()
                            if (isEditingSuperAdminRecord) {
                              return code === 'SUPER_ADMIN' || (code === 'CRM_USER' && !isLocationScoped)
                            }
                            if (code === 'RESIDENT') return false
                            // CRM users are added and edited only from the global settings employee directory.
                            if (code === 'CRM_USER') return !isLocationScoped
                            // Only super admins, from global settings, can give the Super Admin role.
                            if (code === 'SUPER_ADMIN') return canManageSuperAdmins || field.value === 'SUPER_ADMIN'
                            return true
                          })
                          .map((r) => (
                            <SelectItem key={r.id} value={r.code}>
                              {r.name} ({r.code})
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.selectedRoleCode?.message && (
                  <p className="mt-1 text-xs font-semibold text-red-500">{errors.selectedRoleCode.message}</p>
                )}
              </div>

              {isPropertyAdminRole && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <AdminDepartmentDesignationFields
                      idPrefix="admin-page"
                      departments={departments}
                      departmentId={selectedAdminDepartmentId || ''}
                      designationId={selectedDesignationId || ''}
                      held={primaryHeldDesignation}
                      onChange={(next) => {
                        setValue('selectedAdminDepartmentId', next.departmentId, { shouldValidate: true })
                        setValue('selectedDesignationId', next.designationId, { shouldValidate: true })
                      }}
                      error={errors.selectedAdminDepartmentId?.message || errors.selectedDesignationId?.message}
                    />
                  </div>
                  {!isLocationScoped && !editingUserId && !paramId && (
                    <p className="text-[11px] font-medium text-gray-500">
                      After you create this Admin, you&apos;ll choose what they can access on their permissions screen.
                    </p>
                  )}
                </div>
              )}

              {!isAdminRole && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="dept-select-page" className="block text-xs font-semibold text-gray-700 mb-1.5">
                        {isEmployeeRole ? 'Department' : 'Assign Operational Department'}{' '}
                        <span className="text-red-500 font-bold">*</span>
                      </Label>
                      <Controller
                        control={control}
                        name="selectedDepartmentId"
                        render={({ field }) => (
                          <Select
                            value={field.value || undefined}
                            onValueChange={(val) => {
                              field.onChange(val || '')
                              const next = departments.find((d) => d.id === val)
                              const cats = next?.jobCategories || []
                              setValue('selectedJobCategoryId', cats.length === 1 ? cats[0]!.id : '')
                              // A designation belongs to its department.
                              const titles = next?.designations || []
                              setValue('selectedDesignationId', titles.length === 1 ? titles[0]!.id : '')
                            }}
                            disabled={isMedicalRole || isCrmRole}
                          >
                            <SelectTrigger
                              id="dept-select-page"
                              className={`w-full rounded-xl border ${errors.selectedDepartmentId?.message ? 'border-red-500' : 'border-gray-200'} bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs disabled:bg-gray-100 disabled:text-gray-500 h-auto`}
                            >
                              <SelectValue placeholder="Select Department" />
                            </SelectTrigger>
                            <SelectContent>
                              {isMedicalRole
                                ? availableDepartments.map((d) => (
                                    <SelectItem key={d.id} value={d.id}>
                                      {d.name} ({d.code})
                                    </SelectItem>
                                  ))
                                : renderDepartmentOptions({
                                    departments: availableDepartments,
                                    // A department, and a workflow, belong to one of the person's roles only.
                                    blockReason: (d) =>
                                      canHaveExtraRoles
                                        ? departmentBlockReason(d, otherRoleDepartmentIds, departments)
                                        : '',
                                  })}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      {errors.selectedDepartmentId?.message && (
                        <p className="mt-1 text-xs font-semibold text-red-500">{errors.selectedDepartmentId.message}</p>
                      )}
                    </div>

                    {isEmployeeRole && (
                      <DesignationSelect
                        id="designation-select-page"
                        department={selectedDepartment}
                        value={selectedDesignationId || ''}
                        held={primaryHeldDesignation}
                        onChange={(id) => setValue('selectedDesignationId', id, { shouldValidate: true })}
                        error={errors.selectedDesignationId?.message}
                      />
                    )}

                    <div>
                      <Label htmlFor="job-cat-select-page" className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Select Job Category <span className="text-red-500 font-bold">*</span>
                      </Label>
                      <Controller
                        control={control}
                        name="selectedJobCategoryId"
                        render={({ field }) => (
                          <Select
                            value={field.value || undefined}
                            onValueChange={(val) => field.onChange(val || '')}
                            disabled={isNurseOrCaregiverRole || availableJobCategories.length === 0}
                          >
                            <SelectTrigger
                              id="job-cat-select-page"
                              className={`w-full rounded-xl border ${errors.selectedJobCategoryId?.message ? 'border-red-500' : 'border-gray-200'} bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs disabled:bg-gray-100 disabled:text-gray-500 h-auto`}
                            >
                              <SelectValue
                                placeholder={
                                  availableJobCategories.length > 0
                                    ? 'Select Job Category'
                                    : isCrmRole
                                      ? isLoadingCrmOptions
                                        ? 'Loading CRM job categories...'
                                        : 'No CRM job categories available'
                                      : 'Select a department first'
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {availableJobCategories.map((jc) => (
                                <SelectItem key={jc.id} value={jc.id}>
                                  {jc.name} ({jc.code})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      {errors.selectedJobCategoryId?.message && (
                        <p className="mt-1 text-xs font-semibold text-red-500">
                          {errors.selectedJobCategoryId.message}
                        </p>
                      )}
                      {isCrmRole && isCrmOptionsError && (
                        <p className="mt-1 text-[11px] text-amber-600">
                          Rely CRM is not reachable, so CRM job categories and managers cannot be loaded right now.
                        </p>
                      )}
                    </div>
                  </div>

                  {requiresCrmReportingTo && (
                    <div className="max-w-md">
                      <Label
                        htmlFor="crm-reporting-to-select"
                        className="block text-xs font-semibold text-gray-700 mb-1.5"
                      >
                        Reporting To <span className="text-red-500 font-bold">*</span>
                      </Label>
                      <Controller
                        control={control}
                        name="crmReportingToEmail"
                        render={({ field }) => (
                          <Select
                            value={field.value || undefined}
                            onValueChange={(val) => field.onChange(val || '')}
                            disabled={isLoadingCrmManagers || crmReportingManagers.length === 0}
                          >
                            <SelectTrigger
                              id="crm-reporting-to-select"
                              className={`w-full rounded-xl border ${errors.crmReportingToEmail?.message ? 'border-red-500' : 'border-gray-200'} bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs disabled:bg-gray-100 disabled:text-gray-500 h-auto`}
                            >
                              <SelectValue
                                placeholder={
                                  isLoadingCrmManagers
                                    ? 'Loading CRM managers...'
                                    : crmReportingManagers.length > 0
                                      ? 'Select Reporting Manager'
                                      : 'No eligible CRM managers available'
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {crmReportingManagers.map((mgr) => (
                                <SelectItem key={mgr.email} value={mgr.email}>
                                  {mgr.fullName} ({mgr.roleName || mgr.role}) · {mgr.email}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      {errors.crmReportingToEmail?.message && (
                        <p className="mt-1 text-xs font-semibold text-red-500">{errors.crmReportingToEmail.message}</p>
                      )}
                      {!isLoadingCrmManagers && crmReportingManagers.length === 0 && (
                        <p className="mt-1 text-[11px] text-amber-600">
                          No eligible reporting managers in Rely CRM. Create a Sales Admin or Sales Manager first.
                        </p>
                      )}
                    </div>
                  )}

                  {isEmployeeRole && canBeOutsourced(selectedDepartment) && (
                    <OutsourcedFields
                      idPrefix="main-role"
                      value={primaryOutsourced}
                      onChange={setPrimaryOutsourced}
                      showErrors={showOutsourcedErrors}
                    />
                  )}

                  {isDoctorRole && renderDoctorDetails(isVisitingJobCategory)}
                </div>
              )}

              {!isLocationScoped && !isSuperAdminRole && !isCrmRole && (
                <div className="border-t border-gray-100 pt-4">
                  <RolePropertyPicker
                    properties={availableProperties}
                    selected={Array.from(selectedPropertyIds)}
                    onChange={setPrimaryProperties}
                    // An Admin's properties can't be copied to other roles: a property is in one Admin role only.
                    onApplyToAllRoles={
                      canHaveExtraRoles && extraRoles.length > 0 && !isPropertyAdminRole
                        ? () => applyPropertiesToAllRoles(Array.from(selectedPropertyIds))
                        : undefined
                    }
                    error={propertySelectionError || undefined}
                    reportsTo={
                      isPropertyAdminRole
                        ? reportsToConfig('ADMIN', 'admin', 'Reports to (Admin role)')
                        : selectedDepartmentId
                          ? reportsToConfig(selectedDepartmentId, 'staff', selectedDepartment?.name)
                          : undefined
                    }
                  />
                  <p className="mt-1.5 text-[11px] text-gray-500">
                    Shifts of the same person can&apos;t overlap, at any property or in any role.
                  </p>
                </div>
              )}
              {/* Elsewhere Reports to is chosen beside each property picked above. */}
              {isLocationScoped && !isSuperAdminRole && !isPropertyAdminRole && selectedDepartmentId && (
                <AdminReportsToSection
                  mode="staff"
                  heading={`Reports to${selectedDepartment?.name ? ` · ${selectedDepartment.name}` : ''}`}
                  propertyIds={selectedLocationId ? [selectedLocationId] : []}
                  properties={availableProperties}
                  userId={editingUserId || paramId || null}
                  value={reporting[selectedDepartmentId] || {}}
                  onChange={(next) => setRoleReporting(selectedDepartmentId, next)}
                />
              )}
              {canHaveExtraRoles && (
                <AdditionalRolesSection
                  reportsToFor={(draft) => {
                    if (draft.roleCode === 'ADMIN') return reportsToConfig('ADMIN', 'admin', 'Reports to (Admin role)')
                    if (!draft.departmentId) return undefined
                    return reportsToConfig(
                      draft.departmentId,
                      'staff',
                      departments.find((d) => d.id === draft.departmentId)?.name,
                    )
                  }}
                  renderReportsTo={(draft) => {
                    if (draft.roleCode === 'ADMIN' || !draft.departmentId) return null
                    const dept = departments.find((d) => d.id === draft.departmentId)
                    const locIds = isLocationScoped && selectedLocationId ? [selectedLocationId] : draft.locIds
                    return (
                      <AdminReportsToSection
                        mode="staff"
                        compact
                        heading={`Reports to${dept?.name ? ` · ${dept.name}` : ''}`}
                        propertyIds={locIds}
                        properties={availableProperties}
                        userId={editingUserId || paramId || null}
                        value={reporting[draft.departmentId] || {}}
                        onChange={(next) => setRoleReporting(draft.departmentId, next)}
                      />
                    )
                  }}
                  drafts={extraRoles}
                  onChange={(next) => {
                    setExtraRoles(next)
                    if (Object.keys(extraRoleErrors).length > 0) setExtraRoleErrors({})
                  }}
                  departments={departments}
                  primaryRoleCode={roleUpper}
                  primaryDepartmentId={selectedDepartmentId || ''}
                  properties={availableProperties}
                  showProperties={!isLocationScoped}
                  // On a property's screen a new role is held at that property only.
                  defaultLocIds={
                    isLocationScoped && selectedLocationId ? [selectedLocationId] : Array.from(selectedPropertyIds)
                  }
                  errors={extraRoleErrors}
                  otherDepartmentIds={keptRoles.map((r) => r.departmentId || '').filter(Boolean)}
                  onApplyToAllRoles={applyPropertiesToAllRoles}
                  doctorDetails={
                    extraDoctor ? renderDoctorDetails(isVisitingCategoryId(extraDoctor.jobCategoryId)) : undefined
                  }
                />
              )}
              {isLocationScoped && adminPropertyIds.length > 0 && (
                <AdminReportsToSection
                  propertyIds={adminPropertyIds}
                  heading="Reports to (Admin role)"
                  properties={availableProperties}
                  userId={editingUserId || paramId || null}
                  value={reporting.ADMIN || {}}
                  onChange={(next) => setRoleReporting('ADMIN', next)}
                />
              )}
              {amenitiesRole && (
                <AmenityAssignmentPicker
                  propertyIds={amenitiesRole.propertyIds}
                  properties={availableProperties}
                  value={amenityIds}
                  onChange={(next) => {
                    setAmenityIds(next)
                    if (amenityError) setAmenityError(null)
                  }}
                  onOptionsLoaded={(options: AmenityOption[]) =>
                    setAmenityPropertyOf((prev) => ({
                      ...prev,
                      ...Object.fromEntries(options.map((o) => [o.id, o.propertyId])),
                    }))
                  }
                  roleLabel={amenitiesRole.label}
                  error={amenityError || undefined}
                />
              )}
            </CardContent>
          </Card>

          {/* Section 3: User Account Credentials (positioned directly ABOVE Property Locations) */}
          <Card className="gap-0 rounded-3xl border border-white/60 bg-white/80 p-6 shadow-lg backdrop-blur-xl space-y-5">
            <CardHeader className="p-0 border-b border-gray-100 pb-3">
              <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Key className="w-5 h-5 text-[#005390]" />
                Employee Account Credentials
              </CardTitle>
            </CardHeader>

            <CardContent className="p-0">
              {hasNoLogin ? (
                <p className="text-xs font-medium text-gray-600">
                  No username or password needed. Outsourced staff don&apos;t log in to the staff app.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <Input
                    label="Username (Login Handle)"
                    required
                    {...registerFiltered('username', (value) => value.replace(/\s/g, '').slice(0, 30))}
                    error={errors.username?.message}
                    placeholder="e.g. ravi_kumar"
                    icon={<User className="h-4 w-4 text-gray-400" />}
                    maxLength={30}
                    autoComplete="off"
                    readOnly={!credentialsUnlocked}
                    onFocus={() => setCredentialsUnlocked(true)}
                  />
                  <Input
                    label="Password"
                    type="password"
                    {...register('password')}
                    error={errors.password?.message}
                    helperText="Password cannot be viewed for security reasons, but you can enter a new password here to update it."
                    required={isSuperAdminRole && !isEditMode}
                    placeholder={
                      isEditMode && fetchedUser?.username
                        ? 'Leave blank to keep existing password'
                        : isSuperAdminRole
                          ? 'Set the Super Admin login password'
                          : 'Set custom password (defaults to Password@123)'
                    }
                    icon={<Lock className="h-4 w-4 text-gray-400" />}
                    autoComplete="new-password"
                    readOnly={!credentialsUnlocked}
                    onFocus={() => setCredentialsUnlocked(true)}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Section 4: Property Location Scopes (user_locations mapping) */}
          {!isLocationScoped && isSuperAdminRole && (
            <Card className="gap-0 rounded-3xl border border-rose-100 bg-rose-50/60 p-6 shadow-lg space-y-1">
              <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-rose-600" />
                All Properties
              </CardTitle>
              <CardDescription className="text-xs text-gray-600">
                Super Admins have access to every property, including properties added later.
              </CardDescription>
            </Card>
          )}
          {!isLocationScoped && isCrmRole && (
            <Card className="gap-0 rounded-3xl border border-sky-100 bg-sky-50/60 p-6 shadow-lg space-y-1">
              <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-sky-600" />
                No Property
              </CardTitle>
              <CardDescription className="text-xs text-gray-600">
                CRM users work only in Rely CRM, so they are not assigned to a property.
              </CardDescription>
            </Card>
          )}
          {/* Full Page Footer Bar */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200/80">
            <Button
              variant="cancel"
              type="button"
              onClick={() => {
                resetForm()
                navigate(isLocationScoped ? '/admin/employees' : '/global-settings/users')
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={isSubmitting}>
              {isEditMode ? 'Update Employee & Save Properties' : 'Create Employee & Save Properties'}
            </Button>
          </div>
        </form>
      </div>
    )
  }

  const availableFilterCategories =
    selectedDepartmentFilter !== 'ALL'
      ? departments.find((d) => d.id === selectedDepartmentFilter)?.jobCategories || []
      : // Custom departments use their workflow's job categories: list each once.
        departments.filter((d) => !d.isCustom).flatMap((d) => d.jobCategories || [])

  const displayUsers = users.filter((u) => {
    const uRecord = u as unknown as Record<string, unknown>
    const uRoleObj = uRecord.role as { code?: string } | undefined
    const isSa =
      u.isSuperAdmin ||
      u.username === 'superadmin' ||
      uRoleObj?.code === 'SUPER_ADMIN' ||
      u.userLocations?.some((ul) => ul.role?.code === 'SUPER_ADMIN') ||
      u.userRoles?.some((ur) => ur.role?.code === 'SUPER_ADMIN')
    // Super admins appear only in the global settings list, for super admins.
    if (isSa && !canManageSuperAdmins) return false

    if (selectedDepartmentFilter !== 'ALL') {
      const hasDept = u.userLocations?.some((ul) => {
        const ulRec = ul as Record<string, unknown>
        const dId =
          ul.departmentId ||
          (ulRec.department_id as string) ||
          (ulRec.departmentId as string) ||
          (ul.department as { id?: string } | undefined)?.id
        return dId === selectedDepartmentFilter
      })
      if (!hasDept) return false
    }

    if (selectedJobCategoryFilter !== 'ALL') {
      const hasCat = u.userLocations?.some((ul) => {
        const ulRec = ul as Record<string, unknown>
        const cId =
          ul.jobCategoryId ||
          (ulRec.job_category_id as string) ||
          (ulRec.jobCategoryId as string) ||
          (ul.jobCategory as { id?: string } | undefined)?.id
        return cId === selectedJobCategoryFilter
      })
      if (!hasCat) return false
    }

    if (selectedRoleFilter !== 'ALL') {
      const targetRole = selectedRoleFilter.toUpperCase()
      const roleCodes: string[] = []
      const roleNames: string[] = []
      // A CRM user holds no locations: isCrmUser is their role.
      if (u.isCrmUser) roleCodes.push('CRM_USER')
      if (uRoleObj?.code) roleCodes.push(uRoleObj.code.toUpperCase())

      const uRoleWithName = uRecord.role as { name?: string } | undefined
      if (uRoleWithName?.name) roleNames.push(uRoleWithName.name.toUpperCase())

      u.userRoles?.forEach((ur) => {
        const urObj = ur as unknown as Record<string, unknown>
        const code = ur.role?.code || (urObj.code as string | undefined)
        const name = ur.role?.name || (urObj.name as string | undefined)
        if (code) roleCodes.push(code.toUpperCase())
        if (name) roleNames.push(name.toUpperCase())
      })

      u.userLocations?.forEach((ul) => {
        const ulObj = ul as unknown as Record<string, unknown>
        const code = ul.role?.code || (ulObj.code as string | undefined)
        const name = ul.role?.name || (ulObj.name as string | undefined)
        if (code) roleCodes.push(code.toUpperCase())
        if (name) roleNames.push(name.toUpperCase())
      })

      if (!roleCodes.includes(targetRole) && !roleNames.includes(targetRole)) return false
    }

    // Location filter (global view only). Super admins cover every property.
    if (!isLocationScoped && selectedLocationFilter !== 'ALL' && !isSa) {
      const locName = availableProperties.find((p) => p.id === selectedLocationFilter)?.property_name?.toLowerCase()
      const atLocation =
        u.assignedProperties?.some(
          (p) => p.id === selectedLocationFilter || (!!locName && p.property_name?.toLowerCase() === locName),
        ) || u.userLocations?.some((ul) => ul.locId === selectedLocationFilter)
      if (!atLocation) return false
    }

    if (selectedStatusFilter === 'ACTIVE' && (!u.isActive || u.status !== 'ACTIVE')) return false
    if (selectedStatusFilter === 'INACTIVE' && u.isActive && u.status === 'ACTIVE') return false

    if (selectedDesignationFilter === 'MISSING' && !(u.roles || []).some(needsDesignation)) return false

    const isCrmUserEntry =
      Boolean(u.isCrmUser) || u.userLocations?.some((ul) => (ul.role?.code || '').toUpperCase() === 'CRM_USER')
    const hasOperationalRole =
      u.userLocations?.some((ul) => {
        const c = (ul.role?.code || '').toUpperCase()
        return Boolean(c) && c !== 'CRM_USER'
      }) || Boolean(u.isSuperAdmin)

    if (selectedUserTypeTab === 'CRM_USERS' && !isCrmUserEntry) return false
    if (selectedUserTypeTab === 'ACTIVE_STAFF' && !hasOperationalRole) return false

    if (debouncedSearch.trim()) {
      const term = debouncedSearch.trim().toLowerCase()
      const firstName = u.profile?.firstName || u.profile?.first_name || ''
      const lastName = u.profile?.lastName || u.profile?.last_name || ''
      const fullName = [firstName, lastName].filter(Boolean).join(' ').toLowerCase()
      const username = (u.username || '').toLowerCase()
      const email = (u.email || '').toLowerCase()
      const phone = (u.phone || u.profile?.phone || '').toLowerCase()
      const empCode = (u.profile?.employeeCode || u.profile?.employee_code || '').toLowerCase()
      const dateOfJoining = (u.profile?.dateOfJoining || u.profile?.date_of_joining || '').toLowerCase()

      return (
        fullName.includes(term) ||
        username.includes(term) ||
        email.includes(term) ||
        phone.includes(term) ||
        empCode.includes(term) ||
        dateOfJoining.includes(term)
      )
    }

    return true
  })

  const userColumns: ColumnDef<UserItem>[] = [
    {
      accessorKey: 'username',
      header: 'Employee',
      cell: ({ row }) => <EmployeeIdentity user={row.original} />,
    },
    {
      id: 'contact',
      header: 'Contact',
      cell: ({ row }) => <EmployeeContact user={row.original} />,
    },
    {
      id: 'departmentCategory',
      header: 'Department',
      cell: ({ row }) => {
        const u = row.original
        const pairs: Array<{ deptName?: string; catName?: string; isAdmin?: boolean }> = []
        // Same order as the Role column.
        if (u.roles && u.roles.length > 1) {
          // Every role gets a row (even without a department), so rows line up with the roles.
          for (const r of u.roles) {
            pairs.push({
              deptName: r.departmentLabel || r.department?.name || '—',
              catName: r.jobCategory?.name,
              isAdmin: (r.roleCode || '').toUpperCase() === 'ADMIN',
            })
          }
          return <DepartmentCell pairs={pairs} rows />
        }
        if (u.roles && u.roles.length === 1) {
          const r = u.roles[0]!
          // The department name typed for the role, else its department's name.
          const deptName = r.departmentLabel || r.department?.name || undefined
          const isAdmin = (r.roleCode || '').toUpperCase() === 'ADMIN'
          if (deptName || r.jobCategory?.name || isAdmin) {
            pairs.push({ deptName, catName: r.jobCategory?.name, isAdmin })
          } else if (isSuperAdminUser(u) && (u.crmJobCategoryCode || '').toUpperCase() === 'CRM_SALESADMIN') {
            pairs.push({ deptName: 'CRM', catName: 'Sales Admin' })
          }
          return <DepartmentCell pairs={pairs} />
        }

        u.userLocations?.forEach((ul) => {
          const ulRec = ul as Record<string, unknown>
          const deptObj = (ul.department || ulRec.department) as { name?: string; id?: string } | undefined
          const catObj = (ul.jobCategory || ulRec.jobCategory) as { name?: string; id?: string } | undefined

          let deptName = deptObj?.name || (ul.departmentName as string) || (ulRec.departmentName as string)
          const deptId =
            deptObj?.id || ul.departmentId || (ulRec.department_id as string) || (ulRec.departmentId as string)

          let catName = catObj?.name || (ul.jobCategoryName as string) || (ulRec.jobCategoryName as string)
          const catId =
            catObj?.id || ul.jobCategoryId || (ulRec.job_category_id as string) || (ulRec.jobCategoryId as string)

          if (!deptName && deptId) {
            const foundDept = departments.find((d) => d.id === deptId)
            if (foundDept) deptName = foundDept.name
          }
          if (!catName && catId) {
            for (const d of departments) {
              const foundCat = d.jobCategories?.find((jc) => jc.id === catId)
              if (foundCat) {
                catName = foundCat.name
                if (!deptName) deptName = d.name
                break
              }
            }
          }

          if (deptName || catName) {
            if (!pairs.some((p) => p.deptName === deptName && p.catName === catName)) {
              pairs.push({ deptName, catName })
            }
          }
        })

        // A CRM user's job category is a Rely CRM code, named from the CRM API.
        if (
          (u.isCrmUser && u.crmJobCategoryCode) ||
          (isSuperAdminUser(u) && (u.crmJobCategoryCode || '').toUpperCase() === 'CRM_SALESADMIN')
        ) {
          const crmCatName = crmJobCategoryName(u.crmJobCategoryCode)
          const crmPair = pairs.find((p) => (p.deptName || '').toUpperCase() === 'CRM')
          if (crmPair) crmPair.catName = crmCatName
          else pairs.push({ deptName: 'CRM', catName: crmCatName })
        }

        return <DepartmentCell pairs={pairs} />
      },
    },
    {
      id: 'roles',
      header: 'Role',
      cell: ({ row }) => {
        const u = row.original
        const reportsTo = u.isCrmUser ? crmReportingManagerName(u.crmReportingToEmail) : undefined
        return (
          <div className="flex flex-col items-start gap-1">
            <RoleDepartmentList user={u} />
            {reportsTo && (
              <span
                className="inline-flex max-w-[180px] items-center rounded-full border border-sky-200 bg-sky-50 px-1.5 py-px text-[9px] font-medium text-sky-700"
                title={u.crmReportingToEmail || undefined}
              >
                <span className="truncate">Reports to {reportsTo}</span>
              </span>
            )}
          </div>
        )
      },
    },
    {
      id: 'designation',
      header: 'Designation',
      cell: ({ row }) => <DesignationList user={row.original} />,
    },
    {
      id: 'properties',
      header: 'Properties',
      cell: ({ row }) => {
        const u = row.original
        const isSa =
          u.isSuperAdmin ||
          u.userRoles?.some((ur) => ur.role?.code === 'SUPER_ADMIN') ||
          u.userLocations?.some((ul) => ul.role?.code === 'SUPER_ADMIN')
        if (!isSa && u.isCrmUser && !u.userLocations?.length) {
          return <span className="text-gray-400 text-[10px]">Rely CRM only</span>
        }
        const propNames = u.assignedProperties?.map((p) => p.property_name) || []
        const userLocNames =
          u.userLocations
            ?.map(
              (ul: Record<string, unknown>) =>
                (ul.location as { name?: string } | undefined)?.name ||
                (ul.location_name as string) ||
                (ul.property as { property_name?: string } | undefined)?.property_name,
            )
            .filter((name): name is string => typeof name === 'string') || []
        const allProps = Array.from(new Set([...propNames, ...userLocNames]))

        let displayedProps = allProps
        if (isLocationScoped) {
          const locName = selectedLocationName || 'NCL'
          const matched = allProps.filter((pName) => pName.toLowerCase() === locName.toLowerCase())
          displayedProps = matched.length > 0 ? matched : [locName]
        }

        // Several roles: each role's own properties, under its name.
        // Every role keeps its row (lined up with the Department and Role columns).
        const roleGroups = (u.roles || []).map((r) => ({
          key: r.departmentId || r.label,
          label: r.label,
          names: r.locIds
            .map(
              (id) =>
                r.locations?.find((l) => l.locId === id)?.name ||
                availableProperties.find((p) => p.id === id)?.property_name ||
                '',
            )
            .filter(Boolean),
        }))

        if (!isSa && !isLocationScoped && roleGroups.length > 1) {
          return (
            <div className={ROLE_ROWS_CLASS}>
              {roleGroups.map((g) => (
                <div key={g.key} className={`${ROLE_ROW_CLASS} flex-nowrap gap-1 whitespace-nowrap`}>
                  {g.names.length > 0 ? (
                    <PropertyChipList names={g.names} title={`${g.label} locations`} max={2} />
                  ) : (
                    <span className="text-[10px] text-gray-400">—</span>
                  )}
                </div>
              ))}
            </div>
          )
        }

        return (
          <div className="flex flex-wrap gap-1">
            {isSa ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <Building2 className="w-3 h-3" />
                All Properties (Super Admin)
              </span>
            ) : displayedProps.length > 0 ? (
              <PropertyChipList names={displayedProps} title="All locations" />
            ) : (
              <span className="text-gray-400 text-[10px]">All / Unassigned</span>
            )}
          </div>
        )
      },
    },
    {
      id: 'dateOfJoining',
      header: 'Joined',
      cell: ({ row }) => <JoinedDate user={row.original} />,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => <EmployeeStatus user={row.original} />,
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const u = row.original

        const roleCodes: string[] = []
        const roleNames: string[] = []

        const uRecord = u as unknown as Record<string, unknown>
        const uRoleObj = uRecord.role as { name?: string; code?: string } | undefined
        if (uRoleObj?.code) roleCodes.push(uRoleObj.code.toUpperCase())
        if (uRoleObj?.name) roleNames.push(uRoleObj.name.toUpperCase())

        u.userRoles?.forEach((ur) => {
          const urObj = ur as unknown as Record<string, unknown>
          const code = ur.role?.code || (urObj.code as string | undefined)
          const name = ur.role?.name || (urObj.name as string | undefined)
          if (code) roleCodes.push(code.toUpperCase())
          if (name) roleNames.push(name.toUpperCase())
        })

        u.userLocations?.forEach((ul) => {
          const ulObj = ul as unknown as Record<string, unknown>
          const code = ul.role?.code || (ulObj.code as string | undefined)
          const name = ul.role?.name || (ulObj.name as string | undefined)
          if (code) roleCodes.push(code.toUpperCase())
          if (name) roleNames.push(name.toUpperCase())
        })

        const isPropertyAdmin = roleCodes.includes('ADMIN') || roleNames.includes('ADMIN')

        return (
          <div className="text-right">
            <DropdownMenu>
              <DropdownMenuTrigger
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 hover:border-[#005390] hover:bg-[#005390]/10 hover:text-[#005390] transition-colors cursor-pointer shadow-2xs"
                title="Actions"
              >
                <MoreVertical className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-48 rounded-2xl p-1.5 shadow-xl border border-gray-100 bg-white"
              >
                <DropdownMenuItem
                  onClick={() =>
                    navigate(
                      isLocationScoped ? `/admin/employees/details/${u.id}` : `/global-settings/users/details/${u.id}`,
                    )
                  }
                  className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-[#005390]/10 hover:text-[#005390] rounded-xl cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5 text-[#005390]" />
                  View Profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    navigate(isLocationScoped ? `/admin/employees/edit/${u.id}` : `/global-settings/edit-user/${u.id}`)
                  }
                  className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-[#005390]/10 hover:text-[#005390] rounded-xl cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#005390]" />
                  Edit Employee Details
                </DropdownMenuItem>
                {!isLocationScoped && !isSuperAdminUser(u) && !u.isCrmUser && (
                  <DropdownMenuItem
                    onClick={() => setManageLocationsUser(u)}
                    className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-[#005390]/10 hover:text-[#005390] rounded-xl cursor-pointer"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#005390]" />
                    Manage Locations
                  </DropdownMenuItem>
                )}
                {isPropertyAdmin && (
                  <DropdownMenuItem
                    onClick={() => navigate(`/global-settings/permissions/${u.id}`)}
                    className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-[#005390]/10 hover:text-[#005390] rounded-xl cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#005390]" />
                    Manage Permissions
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      },
    },
  ]

  const visibleColumns = isLocationScoped ? userColumns.filter((col) => col.id !== 'properties') : userColumns

  // Main User Management Directory View (Standard Data Table)
  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-5 shadow-2xs">
        <div>
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#005390]" />
            Employee Directory
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage employee profiles, assigned properties, and module access permissions.
          </p>
        </div>
        <Button
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={() => {
            resetForm()
            navigate('/global-settings/create-user')
          }}
        >
          Create Employee
        </Button>
      </div>

      {/* Users Directory Table */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'ALL', label: 'All Employees' },
            { id: 'ACTIVE_STAFF', label: 'Active Staff' },
            { id: 'CRM_USERS', label: 'CRM Users' },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.id}
            type="button"
            variant={selectedUserTypeTab === tab.id ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setSelectedUserTypeTab(tab.id)}
            className="rounded-xl text-xs"
          >
            {tab.label}
          </Button>
        ))}
      </div>

      <DataTable
        columns={visibleColumns}
        data={displayUsers}
        isLoading={isLoadingUsers}
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search employees by name, code, phone, or email..."
        onRowClick={(u) =>
          navigate(isLocationScoped ? `/admin/employees/details/${u.id}` : `/global-settings/users/details/${u.id}`)
        }
        filterActions={
          <div className="flex items-center gap-2 flex-wrap">
            {!isLocationScoped && (
              <Select value={selectedLocationFilter} onValueChange={(val) => setSelectedLocationFilter(val ?? 'ALL')}>
                <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-200 shadow-2xs w-auto min-w-[140px]">
                  <SelectValue placeholder="All locations">
                    {(val: string) =>
                      val === 'ALL'
                        ? 'All locations'
                        : availableProperties.find((p) => p.id === val)?.property_name || 'All locations'
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All locations</SelectItem>
                  {availableProperties.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.property_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select
              value={selectedDepartmentFilter}
              onValueChange={(val) => {
                setSelectedDepartmentFilter(val)
                setSelectedJobCategoryFilter('ALL')
              }}
            >
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-200 shadow-2xs w-auto min-w-[140px]">
                <SelectValue placeholder="All departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All departments</SelectItem>
                {departments.map((dept) => (
                  <SelectItem key={dept.id} value={dept.id}>
                    {dept.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedJobCategoryFilter} onValueChange={(val) => setSelectedJobCategoryFilter(val)}>
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-200 shadow-2xs w-auto min-w-[140px]">
                <SelectValue placeholder="All job categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All job categories</SelectItem>
                {availableFilterCategories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedRoleFilter} onValueChange={(val) => setSelectedRoleFilter(val)}>
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-200 shadow-2xs w-auto min-w-[120px]">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All roles</SelectItem>
                {roles.map((role) => (
                  <SelectItem key={role.id} value={role.code || role.name}>
                    {role.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedStatusFilter} onValueChange={(val) => setSelectedStatusFilter(val)}>
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-200 shadow-2xs w-auto min-w-[120px]">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>

            <Select value={selectedDesignationFilter} onValueChange={(val) => setSelectedDesignationFilter(val)}>
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-200 shadow-2xs w-auto min-w-[120px]">
                <SelectValue placeholder="Designation: any" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Designation: any</SelectItem>
                <SelectItem value="MISSING">Designation missing</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      {manageLocationsUser && (
        <ManageLocationsDialog
          key={manageLocationsUser.id}
          user={manageLocationsUser}
          properties={availableProperties}
          onOpenChange={(open) => {
            if (!open) setManageLocationsUser(null)
          }}
        />
      )}
    </div>
  )
}

export default AdminUserManagement
