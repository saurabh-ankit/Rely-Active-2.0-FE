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
  RoleBadges,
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
  useCrmUserOptionsQuery,
  useUpdateUserMutation,
  useUpdateUserPropertiesMutation,
  useUserByIdQuery,
  useUsersQuery,
} from '@/hooks/react-query/user'
import { useLocationStore } from '@/lib/stores/locationStore'
import { useAuth } from '@/hooks/useAuth'
import type { RoleItem, UserItem } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { notifyError, notifySuccess } from '@/utils/toast'
import { getSpecializationsAPI, type Specialization } from '@/lib/services/specializationService'
import { RoleModuleManagement } from './RoleModuleManagement'
import { Checkbox } from '@/components/ui/checkbox'
import { WEEK_DAYS } from '@/pages/ShiftRoster/utils'
import type { WeekDay } from '@/lib/types/roster'

const ROLE_HIERARCHY_ORDER: Record<string, number> = {
  SUPER_ADMIN: 1,
  ADMIN: 2,
  MANAGER: 3,
  DOCTOR: 4,
  NURSE: 5,
  EMPLOYEE: 6,
  CARETAKER: 7,
  VENDOR: 8,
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
    selectedDepartmentId: z.string().optional(),
    selectedJobCategoryId: z.string().optional(),
    selectedManagerId: z.string().optional(),
    crmReportingToId: z.string().optional(),
    consultantFee: z.string().optional(),
    weekOffDays: z.array(z.enum(WEEK_DAYS as unknown as [WeekDay, ...WeekDay[]])).optional(),
  })
  .superRefine((data, ctx) => {
    const isSpecialRole = ['SUPER_ADMIN', 'ADMIN'].includes((data.selectedRoleCode || '').toUpperCase())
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
  const { data: fetchedUser, isLoading: isLoadingUser } = useUserByIdQuery(paramId)
  const isEditingSeededSuperAdmin =
    !!paramId && (fetchedUser?.isSeededSuperAdmin || fetchedUser?.username === 'superadmin')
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
  const [initialUserRoleCode, setInitialUserRoleCode] = useState<string>('')
  const [initialUserDepartmentId, setInitialUserDepartmentId] = useState<string>('')
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<Set<string>>(new Set())
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [propertySelectionError, setPropertySelectionError] = useState<string | null>(null)
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState('ALL')
  const [selectedJobCategoryFilter, setSelectedJobCategoryFilter] = useState('ALL')
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('ALL')
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('ALL')
  const [selectedUserTypeTab, setSelectedUserTypeTab] = useState<'ALL' | 'ACTIVE_STAFF' | 'CRM_USERS'>('ALL')
  const [dateOfBirthInputKey, setDateOfBirthInputKey] = useState(0)
  const [credentialsUnlocked, setCredentialsUnlocked] = useState(false)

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
    resolver: zodResolver(userFormSchema),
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
      selectedDepartmentId: '',
      selectedJobCategoryId: '',
      selectedManagerId: '',
      crmReportingToId: '',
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
  const isMedicalRole = ['DOCTOR', 'NURSE', 'CARETAKER'].includes(roleUpper)
  const isDoctorRole = roleUpper === 'DOCTOR'
  const isNurseOrCaretakerRole = ['NURSE', 'CARETAKER'].includes(roleUpper)
  const isCrmRole = roleUpper === 'CRM_USER'

  const isMultiPropertyRole = isAdminRole
  const selectedDepartmentId = useWatch({ control, name: 'selectedDepartmentId' })
  const selectedJobCategoryId = useWatch({ control, name: 'selectedJobCategoryId' })
  const weekOffDays = useWatch({ control, name: 'weekOffDays' }) || []
  const selectedDepartment = departments.find((d) => d.id === selectedDepartmentId)

  const medDepartment = departments.find(
    (d) => (d.code || '').toUpperCase() === 'MED' || d.name.toLowerCase() === 'medical',
  )
  const crmDepartment = departments.find(
    (d) => (d.code || '').toUpperCase() === 'CRM' || d.name.toLowerCase() === 'crm',
  )

  const availableDepartments = isMedicalRole
    ? medDepartment
      ? [medDepartment]
      : []
    : isCrmRole
      ? crmDepartment
        ? [crmDepartment]
        : []
      : departments.filter(
          (d) =>
            (d.code || '').toUpperCase() !== 'MED' &&
            d.name.toLowerCase() !== 'medical' &&
            (d.code || '').toUpperCase() !== 'CRM' &&
            d.name.toLowerCase() !== 'crm',
        )

  const { data: crmOptions, isLoading: isLoadingCrmOptions } = useCrmUserOptionsQuery(
    undefined,
    editingUserId || paramId || undefined,
    isCrmRole,
  )

  let availableJobCategories = selectedDepartment?.jobCategories || []
  if (isDoctorRole && medDepartment) {
    availableJobCategories = (medDepartment.jobCategories || []).filter(
      (jc) =>
        ['MED_INHOUSE', 'MED_VISITING'].includes((jc.code || '').toUpperCase()) ||
        ['inhouse', 'visiting'].includes(jc.name.toLowerCase()),
    )
  } else if (isNurseOrCaretakerRole && medDepartment) {
    availableJobCategories = (medDepartment.jobCategories || []).filter(
      (jc) => (jc.code || '').toUpperCase() === 'MED_INHOUSE' || jc.name.toLowerCase().includes('inhouse'),
    )
  } else if (isCrmRole) {
    availableJobCategories =
      crmOptions?.jobCategories && crmOptions.jobCategories.length > 0
        ? crmOptions.jobCategories
        : crmDepartment?.jobCategories || []
  }

  const selectedJobCategory = availableJobCategories.find((jc) => jc.id === selectedJobCategoryId)
  const crmRoleByJobCatCode: Record<string, string> = {
    CRM_SALES_ADMIN: 'salesadmin',
    CRM_PRESALES: 'presales',
    CRM_SALES_MANAGER: 'salesmanager',
    CRM_POSTSALES: 'postsales',
  }
  const selectedCrmJobCatOption = isCrmRole
    ? crmOptions?.jobCategories?.find((jc) => jc.id === selectedJobCategoryId)
    : undefined
  const selectedCrmRole = isCrmRole
    ? selectedCrmJobCatOption?.crmRole ||
      crmRoleByJobCatCode[(selectedJobCategory?.code || '').toUpperCase()] ||
      ((selectedJobCategory?.code || '').toUpperCase().startsWith('CRM_')
        ? selectedJobCategory!.code.slice(4).toLowerCase()
        : null)
    : null
  const requiresCrmReportingTo = isCrmRole
    ? selectedCrmJobCatOption
      ? Boolean(selectedCrmJobCatOption.requiresReportingTo)
      : selectedCrmRole === 'presales' || selectedCrmRole === 'salesmanager'
    : false
  const crmReportingManagers = (crmOptions?.reportingManagers || []).filter((mgr) =>
    selectedCrmRole === 'salesmanager' ? (mgr.role || '').toLowerCase() !== 'presales' : true,
  )
  const isLoadingCrmManagers = isCrmRole && isLoadingCrmOptions
  const selectedCrmReportingToId = useWatch({ control, name: 'crmReportingToId' })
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
    } else if (['DOCTOR', 'NURSE', 'CARETAKER'].includes(currentRoleUpper)) {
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
          // Nurse or Caretaker: ONLY Inhouse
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
      const crmJobCats =
        crmOptions?.jobCategories && crmOptions.jobCategories.length > 0
          ? crmOptions.jobCategories
          : crmDepartment?.jobCategories || []
      const validCrmJcIds = new Set(crmJobCats.map((jc) => jc.id))
      if (crmJobCats.length > 0 && (!selectedJobCategoryId || !validCrmJcIds.has(selectedJobCategoryId))) {
        const defaultCrmJc = crmJobCats.find((jc) => (jc.code || '').toUpperCase() === 'CRM_PRESALES') || crmJobCats[0]
        if (defaultCrmJc) {
          setValue('selectedJobCategoryId', defaultCrmJc.id)
        }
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
    if ((!isCrmRole || (selectedJobCategory && !requiresCrmReportingTo)) && selectedCrmReportingToId) {
      setValue('crmReportingToId', '')
    }
  }, [isCrmRole, selectedJobCategory, requiresCrmReportingTo, selectedCrmReportingToId, setValue])

  useEffect(() => {
    if (!isDoctorRole || specializations.length > 0) return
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
  }, [isDoctorRole, specializations.length])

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

  useEffect(() => {
    if (!isMultiPropertyRole && selectedPropertyIds.size > 1) {
      const timer = setTimeout(() => {
        const firstId = Array.from(selectedPropertyIds)[0]
        setSelectedPropertyIds(new Set(firstId ? [firstId] : []))
        setPropertySelectionError(null)
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [isMultiPropertyRole, selectedPropertyIds])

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
    const firstRole = userLocRole?.code || 'EMPLOYEE'
    const firstDept = (userLoc?.departmentId || userLoc?.department_id || '') as string
    const firstJobCat = (userLoc?.jobCategoryId ||
      userLoc?.job_category_id ||
      (userLoc?.jobCategory as { id?: string } | undefined)?.id ||
      '') as string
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
    setValue('crmReportingToId', u.crmReportingToId || '')
    setInitialUserRoleCode(firstRole)
    setInitialUserDepartmentId(firstDept)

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
    setInitialUserRoleCode('')
    setInitialUserDepartmentId('')
    setCredentialsUnlocked(false)
    resetHookForm()
    if (departments.length > 0) setValue('selectedDepartmentId', departments[0].id)
    setValue('selectedJobCategoryId', '')
    setValue('selectedManagerId', '')
    setValue('crmReportingToId', '')
    if (selectedLocationId) {
      setSelectedPropertyIds(new Set([selectedLocationId]))
    } else {
      setSelectedPropertyIds(new Set())
    }
    setErrorMsg(null)
    setPropertySelectionError(null)
  }

  const togglePropertySelection = (pId: string) => {
    const isMulti = ['SUPER_ADMIN', 'ADMIN'].includes((selectedRoleCode || '').toUpperCase())

    setSelectedPropertyIds((prev) => {
      if (!isMulti) {
        if (prev.has(pId)) {
          const next = new Set<string>()
          setPropertySelectionError('At least one property location is mandatory.')
          return next
        } else {
          setPropertySelectionError(null)
          return new Set([pId])
        }
      } else {
        const next = new Set(prev)
        if (next.has(pId)) next.delete(pId)
        else next.add(pId)
        if (next.size === 0) {
          setPropertySelectionError('At least one property location is mandatory.')
        } else {
          setPropertySelectionError(null)
        }
        return next
      }
    })
  }

  const onSubmit = async (values: UserFormValues) => {
    setErrorMsg(null)

    const propertyIdsToSave = Array.from(selectedPropertyIds)
    const isMultiRole = ['SUPER_ADMIN', 'ADMIN'].includes((values.selectedRoleCode || '').toUpperCase())
    const isSuperAdminSubmission = (values.selectedRoleCode || '').toUpperCase() === 'SUPER_ADMIN'
    const isEditSubmission = initialMode === 'edit' || !!editingUserId || !!paramId

    if (isSuperAdminSubmission && !isEditSubmission && !values.password) {
      const msg = 'Set a password so the Super Admin can log in.'
      setError('password', { type: 'manual', message: msg })
      setErrorMsg(msg)
      notifyError('Validation Error', msg)
      return
    }

    if (!isSuperAdminSubmission && propertyIdsToSave.length === 0) {
      const msg = 'At least one property location is mandatory.'
      setErrorMsg(msg)
      setPropertySelectionError(msg)
      notifyError('Validation Error', msg)
      return
    }

    if (!isMultiRole && propertyIdsToSave.length > 1) {
      const msg = `Users with role '${values.selectedRoleCode}' can only be assigned to a single property location. Only Super Admin and Property Admin can have multiple properties.`
      setErrorMsg(msg)
      setPropertySelectionError(msg)
      notifyError('Validation Error', msg)
      return
    }

    setPropertySelectionError(null)

    const isDoctorSubmission = (values.selectedRoleCode || '').toUpperCase() === 'DOCTOR'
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
      ? crmOptions?.jobCategories?.find((jc) => jc.id === values.selectedJobCategoryId)
      : undefined
    const submitCrmRole = isCrmRole
      ? submitCrmJobCatOption?.crmRole ||
        crmRoleByJobCatCode[(submitJobCat?.code || '').toUpperCase()] ||
        ((submitJobCat?.code || '').toUpperCase().startsWith('CRM_') ? submitJobCat!.code.slice(4).toLowerCase() : null)
      : null
    const submitRequiresCrmReporting = isCrmRole
      ? submitCrmJobCatOption
        ? Boolean(submitCrmJobCatOption.requiresReportingTo)
        : submitCrmRole === 'presales' || submitCrmRole === 'salesmanager'
      : false
    const matchedCrmManager = submitRequiresCrmReporting
      ? crmReportingManagers.find((m) => m.crmUserId === values.crmReportingToId)
      : undefined
    if (
      submitRequiresCrmReporting &&
      crmReportingManagers.length > 0 &&
      (!values.crmReportingToId?.trim() || !matchedCrmManager)
    ) {
      const msg = 'Reporting To manager is required for the selected CRM job category.'
      setError('crmReportingToId', { type: 'manual', message: msg })
      setErrorMsg(msg)
      notifyError('Validation Error', msg)
      return
    }
    const switchedFromCrm = initialUserRoleCode.toUpperCase() === 'CRM_USER' && !isCrmRole
    const switchedDepartment =
      Boolean(initialUserDepartmentId) &&
      Boolean(values.selectedDepartmentId) &&
      values.selectedDepartmentId !== initialUserDepartmentId
    const resolvedManagerIdPayload = isSuperAdminSubmission
      ? undefined
      : isCrmRole
        ? submitRequiresCrmReporting
          ? matchedCrmManager?.activeUserId || (isEditSubmission ? null : undefined)
          : isEditSubmission
            ? null
            : undefined
        : switchedFromCrm || switchedDepartment
          ? isEditSubmission
            ? null
            : undefined
          : values.selectedManagerId || undefined
    const isVisitingSubmission =
      isDoctorSubmission &&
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

    try {
      const payload = {
        username: values.username?.trim() || undefined,
        first_name: values.firstName,
        last_name: values.lastName,
        email: values.email,
        phone: values.phone,
        password: values.password || undefined,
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
        roleCode: values.selectedRoleCode,
        departmentId: !['SUPER_ADMIN', 'ADMIN'].includes((values.selectedRoleCode || '').toUpperCase())
          ? values.selectedDepartmentId || undefined
          : undefined,
        jobCategoryId: !['SUPER_ADMIN', 'ADMIN'].includes((values.selectedRoleCode || '').toUpperCase())
          ? values.selectedJobCategoryId || undefined
          : undefined,
        managerId: resolvedManagerIdPayload,
        ...(isCrmRole
          ? {
              crmReportingToId: submitRequiresCrmReporting ? values.crmReportingToId || null : null,
            }
          : {}),
        // Super admins always get every property (the server assigns them).
        propertyIds: isSuperAdminSubmission ? undefined : propertyIdsToSave,
        consultantFee: isVisitingSubmission ? parsedConsultantFee : null,
        // Doctors carry their specializations in the same request.
        ...(isDoctorSubmission
          ? {
              specializationIds: selectedSpecializationIds,
              primarySpecializationId: primarySpecializationId || selectedSpecializationIds[0],
            }
          : {}),
      }

      console.log('[FE AdminUserManagement] Submitting unified form payload:', payload)

      const isEditMode = initialMode === 'edit' || !!editingUserId || !!paramId
      const targetId = editingUserId || paramId

      if (isEditMode && targetId) {
        await updateUserMutation.mutateAsync({ id: targetId, payload })
        notifySuccess(`Employee ${values.firstName} updated successfully!`)
      } else {
        await createUserMutation.mutateAsync(payload)
        notifySuccess(`Employee ${values.firstName} created successfully!`)
      }

      resetForm()
      navigate(isLocationScoped ? '/admin/employees' : '/global-settings/users')
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } }
      const apiMsg = apiErr?.response?.data?.message
      const message = apiMsg || (err instanceof Error ? err.message : 'Failed to save user.')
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
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" autoComplete="off" noValidate>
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
                      onValueChange={(val) => field.onChange(val || '')}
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
                            if (code === 'RESIDENT') return false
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

              {!isAdminRole && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="dept-select-page" className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Assign Operational Department <span className="text-red-500 font-bold">*</span>
                      </Label>
                      <Controller
                        control={control}
                        name="selectedDepartmentId"
                        render={({ field }) => (
                          <Select
                            value={field.value || undefined}
                            onValueChange={(val) => field.onChange(val || '')}
                            disabled={isMedicalRole || isCrmRole}
                          >
                            <SelectTrigger
                              id="dept-select-page"
                              className={`w-full rounded-xl border ${errors.selectedDepartmentId?.message ? 'border-red-500' : 'border-gray-200'} bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs disabled:bg-gray-100 disabled:text-gray-500 h-auto`}
                            >
                              <SelectValue placeholder="Select Department" />
                            </SelectTrigger>
                            <SelectContent>
                              {availableDepartments.map((d) => (
                                <SelectItem key={d.id} value={d.id}>
                                  {d.name} ({d.code})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      {errors.selectedDepartmentId?.message && (
                        <p className="mt-1 text-xs font-semibold text-red-500">{errors.selectedDepartmentId.message}</p>
                      )}
                    </div>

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
                            disabled={isNurseOrCaretakerRole || availableJobCategories.length === 0}
                          >
                            <SelectTrigger
                              id="job-cat-select-page"
                              className={`w-full rounded-xl border ${errors.selectedJobCategoryId?.message ? 'border-red-500' : 'border-gray-200'} bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs disabled:bg-gray-100 disabled:text-gray-500 h-auto`}
                            >
                              <SelectValue
                                placeholder={
                                  availableJobCategories.length > 0
                                    ? 'Select Job Category'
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
                        name="crmReportingToId"
                        render={({ field }) => (
                          <Select
                            value={field.value || undefined}
                            onValueChange={(val) => field.onChange(val || '')}
                            disabled={isLoadingCrmManagers || crmReportingManagers.length === 0}
                          >
                            <SelectTrigger
                              id="crm-reporting-to-select"
                              className={`w-full rounded-xl border ${errors.crmReportingToId?.message ? 'border-red-500' : 'border-gray-200'} bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs disabled:bg-gray-100 disabled:text-gray-500 h-auto`}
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
                                <SelectItem key={mgr.crmUserId} value={mgr.crmUserId}>
                                  {mgr.fullName} ({mgr.roleName || mgr.role})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      {errors.crmReportingToId?.message && (
                        <p className="mt-1 text-xs font-semibold text-red-500">{errors.crmReportingToId.message}</p>
                      )}
                      {!isLoadingCrmManagers && crmReportingManagers.length === 0 && (
                        <p className="mt-1 text-[11px] text-amber-600">
                          No eligible CRM reporting managers found. Create a reporting manager in CRM or Active first
                          when CRM integration is enabled.
                        </p>
                      )}
                    </div>
                  )}

                  {isDoctorRole && isVisitingJobCategory && (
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

                  {isDoctorRole && (
                    <div className="mt-5">
                      <span className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Specializations <span className="text-red-500 font-bold">*</span>
                      </span>
                      <p className="text-[11px] text-gray-500 mb-2.5">
                        Used to match this doctor to residents and appointment slots. Manage the list in Global Settings
                        → Doctor Specializations.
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
                          <Select
                            value={primarySpecializationId}
                            onValueChange={(val) => setPrimarySpecializationId(val)}
                          >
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

                      {specializationError && (
                        <p className="mt-1.5 text-xs font-semibold text-red-500">{specializationError}</p>
                      )}
                    </div>
                  )}
                </div>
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
                    isEditMode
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
          {!isLocationScoped && !isSuperAdminRole && (
            <Card className="gap-0 rounded-3xl border border-white/60 bg-white/80 p-6 shadow-lg backdrop-blur-xl space-y-4">
              <CardHeader className="p-0">
                <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-3">
                  <Building2 className="w-5 h-5 text-[#005390]" />
                  Assign Property <span className="text-red-500 font-bold">*</span>
                </CardTitle>
                <CardDescription className="text-xs text-gray-500 mt-1">
                  {isMultiPropertyRole
                    ? 'Select the property locations this user is authorized to access and operate (multiple allowed for Super Admin & Admin).'
                    : 'Select the single property location this user is assigned to.'}
                </CardDescription>
                {propertySelectionError && (
                  <p className="mt-2 text-xs font-semibold text-red-500 flex items-center gap-1">
                    <span>⚠️</span> {propertySelectionError}
                  </p>
                )}
              </CardHeader>

              <CardContent className="p-0">
                {availableProperties.length === 0 ? (
                  <div className="p-6 text-center text-xs text-gray-400 bg-gray-50/50 rounded-2xl">
                    No properties created yet.
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 pt-2">
                    {availableProperties.map((p) => {
                      const isChecked = selectedPropertyIds.has(p.id)

                      return (
                        <Button
                          variant="ghost"
                          type="button"
                          key={p.id}
                          onClick={() => togglePropertySelection(p.id)}
                          className={`w-full text-left p-4 h-auto whitespace-normal rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between gap-4 font-normal ${
                            isChecked
                              ? 'bg-[#005390]/5 border-[#005390] shadow-sm hover:bg-[#005390]/5'
                              : 'bg-white border-gray-200 hover:border-[#005390]/30 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                                isChecked ? 'bg-[#005390] text-white' : 'bg-gray-100 text-gray-500'
                              }`}
                            >
                              <Building2 className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <h4
                                className={`text-sm font-bold truncate ${isChecked ? 'text-[#005390]' : 'text-gray-900'}`}
                              >
                                {p.property_name}
                              </h4>
                              <span className="text-xs text-gray-500 block truncate">
                                {p.city || 'Facility Property'}
                              </span>
                            </div>
                          </div>

                          <div
                            className={`w-5 h-5 ${isMultiPropertyRole ? 'rounded-md' : 'rounded-full'} flex items-center justify-center transition-colors shrink-0 ${
                              isChecked ? 'bg-[#005390] text-white' : 'border border-gray-300 bg-white'
                            }`}
                          >
                            {isChecked &&
                              (isMultiPropertyRole ? (
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              ) : (
                                <div className="w-2 h-2 rounded-full bg-white" />
                              ))}
                          </div>
                        </Button>
                      )
                    })}
                  </div>
                )}
              </CardContent>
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
      : departments.flatMap((d) => d.jobCategories || [])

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

    if (selectedStatusFilter === 'ACTIVE' && (!u.isActive || u.status !== 'ACTIVE')) return false
    if (selectedStatusFilter === 'INACTIVE' && u.isActive && u.status === 'ACTIVE') return false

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
        const pairs: Array<{ deptName?: string; catName?: string }> = []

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

        return <DepartmentCell pairs={pairs} />
      },
    },
    {
      id: 'roles',
      header: 'Role',
      cell: ({ row }) => <RoleBadges user={row.original} />,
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

        return (
          <div className="flex flex-wrap gap-1">
            {isSa ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <Building2 className="w-3 h-3" />
                All Properties (Super Admin)
              </span>
            ) : displayedProps.length > 0 ? (
              displayedProps.map((pName, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                >
                  <Building2 className="w-3 h-3" />
                  {pName}
                </span>
              ))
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

        const isPropertyAdmin =
          roleCodes.includes('ADMIN') || roleNames.some((n) => n === 'PROPERTY ADMIN' || n.includes('PROPERTY ADMIN'))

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
          </div>
        }
      />
    </div>
  )
}

export default AdminUserManagement
