import { Label } from '@/components/ui/label'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import { useNavigate } from 'react-router-dom'
import { Edit, Eye, MoreVertical, Network, Plus, UserCheck } from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/ui/data-table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useDepartmentsQuery, useRolesQuery } from '@/hooks/react-query/rbac'
import { useUsersQuery, useUpdateUserMutation } from '@/hooks/react-query/user'
import { useLocationStore } from '@/lib/stores/locationStore'
import type { UserItem } from '@/lib/types'
import { notifyError, notifySuccess } from '@/utils/toast'
import { AdminUserManagement } from '@/pages/GlobalSettings/components/AdminUserManagement'
import { EmployeeDetailsScreen } from '@/pages/Employees/components/EmployeeDetailsScreen'
import { useLocationContext } from '@/hooks/useLocation'

import { useDebounce } from '@/hooks/useDebounce'
import {
  DepartmentCell,
  EmployeeContact,
  EmployeeIdentity,
  EmployeeStatus,
  JoinedDate,
  DesignationList,
  ROLE_ROW_CLASS,
  ROLE_ROWS_CLASS,
  RoleDepartmentList,
} from '@/components/employees/EmployeeCells'
import { roleTitleOf } from '@/components/employees/roleTitle'
import { needsDesignation } from '@/utils/designation'

interface LocationRec {
  id?: string
  locId?: string
  loc_id?: string
  locationId?: string
  departmentId?: string
  department_id?: string
  departmentName?: string
  department?: { name?: string }
  jobCategoryId?: string
  job_category_id?: string
  jobCategoryName?: string
  jobCategory?: { id?: string; name?: string }
  managerId?: string
  manager_id?: string
  manager?: {
    id?: string
    username?: string
    profile?: {
      firstName?: string
      first_name?: string
      lastName?: string
      last_name?: string
      employeeCode?: string
      employee_code?: string
    }
    userLocations?: LocationRec[]
  }
  role?: { code?: string; name?: string }
  name?: string
  code?: string
}

interface RoleRec {
  role?: { code?: string; name?: string }
  departmentId?: string
  department_id?: string
  name?: string
  code?: string
}

interface EmployeeDirectoryPageProps {
  initialView?: 'list' | 'create' | 'edit' | 'view'
}

export default function EmployeeDirectoryPage({ initialView = 'list' }: EmployeeDirectoryPageProps) {
  const navigate = useNavigate()
  const { hasResourcePermission } = useLocationContext()
  // The directory follows Employee › Directory & profiles.
  const canCreateEmployee = hasResourcePermission('EMPLOYEE.DIRECTORY', 'create')
  const canUpdateEmployee = hasResourcePermission('EMPLOYEE.DIRECTORY', 'update')

  const selectedLocationId = useLocationStore((state) => state.selectedLocationId)
  const [searchTerm, setSearchTerm] = useState('')
  const debouncedSearch = useDebounce(searchTerm, 400)
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState('ALL')
  const [selectedJobCategoryFilter, setSelectedJobCategoryFilter] = useState('ALL')
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('ALL')
  /** ALL | NOT_REPORTING | REPORTING (staff only; admins don't report). */
  const [selectedReportingFilter, setSelectedReportingFilter] = useState('ALL')
  const [selectedDesignationFilter, setSelectedDesignationFilter] = useState('ALL')
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('ALL')

  const { data: users = [], isLoading } = useUsersQuery(debouncedSearch)
  const { data: departments = [] } = useDepartmentsQuery()
  const { data: roles = [] } = useRolesQuery()
  const updateUserMutation = useUpdateUserMutation()

  const [selectedUserForManager, setSelectedUserForManager] = useState<UserItem | null>(null)
  /** Reports to being chosen, per role here: role key (its department, or ADMIN) → admin id ('' = Not reporting). */
  const [draftReports, setDraftReports] = useState<Record<string, string>>({})
  const [isSavingManager, setIsSavingManager] = useState(false)

  // Employees report to the admin chosen for them at this property; none chosen = Not reporting.
  const { data: adminInfo } = useQuery({
    queryKey: ['property-admins', selectedLocationId],
    queryFn: async () => {
      const res = await api.get(API_ENDPOINTS.property.admins(selectedLocationId!))
      return res.data?.data as { admins: Array<{ id: string; name: string; employeeCode: string | null }> }
    },
    enabled: !!selectedLocationId && initialView === 'list',
  })
  const propertyAdmins = adminInfo?.admins ?? []
  /** Is this person an Admin at the selected property? (Admins can also report to a Super Admin.) */
  const isAdminHere = (u: UserItem) =>
    (u.roles || []).some(
      (r) =>
        (r.roleCode || '').toUpperCase() === 'ADMIN' && (!selectedLocationId || r.locIds.includes(selectedLocationId)),
    )
  // An Admin reports to a Super Admin or another Admin of this property (not themselves).
  const managerFor = selectedUserForManager && isAdminHere(selectedUserForManager) ? selectedUserForManager : null
  const { data: adminManagerInfo } = useQuery({
    queryKey: ['property-admins', selectedLocationId, 'for-admin', managerFor?.id || ''],
    queryFn: async () => {
      const res = await api.get(
        `${API_ENDPOINTS.property.admins(selectedLocationId!)}?for=admin&exclude=${encodeURIComponent(managerFor!.id)}`,
      )
      return res.data?.data as {
        admins: Array<{ id: string; name: string; employeeCode: string | null; isSuperAdmin?: boolean }>
      }
    },
    enabled: !!selectedLocationId && !!managerFor,
  })
  if (initialView === 'create') {
    return <AdminUserManagement initialMode="create" isLocationScoped={true} />
  }

  if (initialView === 'edit') {
    return <AdminUserManagement initialMode="edit" isLocationScoped={true} />
  }

  if (initialView === 'view') {
    return <EmployeeDetailsScreen isGlobalMode={false} />
  }

  /** This employee's row for the selected property (reporting is per property). */
  const locHere = (u: UserItem) =>
    (u.userLocations as LocationRec[] | undefined)?.find(
      (l) => (l.locId || l.loc_id || l.locationId) === selectedLocationId,
    ) || (u.userLocations?.[0] as LocationRec | undefined)

  /** The person's rows at the selected property only (one per role held here). */
  const rowsHere = (u: UserItem): LocationRec[] => {
    const all = (u.userLocations as LocationRec[] | undefined) || []
    if (!selectedLocationId) return all
    return all.filter((l) => (l.locId || l.loc_id || l.locationId) === selectedLocationId)
  }

  /** The person's roles held at the selected property (e.g. only "tester", not their Driver role elsewhere). */
  const withRolesHere = (u: UserItem): UserItem =>
    u.roles && selectedLocationId ? { ...u, roles: u.roles.filter((r) => r.locIds.includes(selectedLocationId)) } : u

  /** A role's key in draftReports: its department (an Admin role has none). */
  const roleKey = (r: { departmentId: string | null }) => r.departmentId || 'ADMIN'
  /**
   * Each role the person holds here, with who it reports to: Reports To is per role (department) at
   * a property, so one person can report to different admins for different departments.
   */
  const roleReportsHere = (u: UserItem) => {
    const rows = rowsHere(u)
    return (withRolesHere(u).roles || [])
      .filter((r) => (r.roleCode || '').toUpperCase() !== 'SUPER_ADMIN')
      .map((r) => {
        const rowId = selectedLocationId ? r.userLocationIds?.[selectedLocationId] : undefined
        const row =
          rows.find((l) => !!rowId && l.id === rowId) ||
          rows.find((l) => (l.departmentId || l.department_id || null) === (r.departmentId || null))
        return {
          role: r,
          manager: row?.manager,
          managerId: row?.managerId || row?.manager_id || row?.manager?.id || '',
        }
      })
  }

  const handleSaveReportingManager = async () => {
    if (!selectedUserForManager) return
    try {
      setIsSavingManager(true)
      const here = locHere(selectedUserForManager)
      const locIdToUse = selectedLocationId || here?.locId || here?.loc_id || here?.locationId || ''

      // Each role here reports to its own admin; other properties keep theirs.
      const payload: Record<string, unknown> = {
        reportsTo: roleReportsHere(selectedUserForManager).map(({ role }) => ({
          locId: locIdToUse,
          departmentId: role.departmentId || null,
          managerId: draftReports[roleKey(role)] || null,
        })),
      }

      await updateUserMutation.mutateAsync({
        id: selectedUserForManager.id,
        payload,
      })

      notifySuccess('Reports to updated')
      setSelectedUserForManager(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An error occurred'
      notifyError('Failed to update Reports to', msg)
    } finally {
      setIsSavingManager(false)
    }
  }

  // Job categories offered by the filter: those of the chosen department, or all of them.
  const availableFilterCategories =
    selectedDepartmentFilter !== 'ALL'
      ? departments.find((d) => d.id === selectedDepartmentFilter)?.jobCategories || []
      : departments.flatMap((d) => d.jobCategories || [])

  // Filter out SUPER_ADMIN and apply search & department filters
  const filteredUsers = users.filter((u) => {
    const primaryLoc = u.userLocations?.[0] as LocationRec | undefined
    const roleCode = (primaryLoc?.role?.code || '').toUpperCase()

    // 1. Exclude Super Admin from everywhere in tables
    if (u.username === 'superadmin' || roleCode === 'SUPER_ADMIN') {
      return false
    }

    // 2. Department match (any of their roles at this property)
    const here = rowsHere(u)
    if (
      selectedDepartmentFilter !== 'ALL' &&
      !here.some((l) => (l.departmentId || l.department_id || '') === selectedDepartmentFilter)
    ) {
      return false
    }

    // 3. Job category match
    if (selectedJobCategoryFilter !== 'ALL') {
      const hasCat = here.some(
        (ul: LocationRec) =>
          (ul.jobCategoryId || ul.job_category_id || ul.jobCategory?.id) === selectedJobCategoryFilter,
      )
      if (!hasCat) return false
    }

    if (selectedRoleFilter !== 'ALL') {
      const targetRole = selectedRoleFilter.toUpperCase()
      const roleCodes: string[] = []
      const roleNames: string[] = []
      const uRecord = u as unknown as Record<string, unknown>
      const uRoleObj = uRecord.role as { name?: string; code?: string } | undefined
      if (uRoleObj?.code) roleCodes.push(uRoleObj.code.toUpperCase())
      if (uRoleObj?.name) roleNames.push(uRoleObj.name.toUpperCase())
      u.userRoles?.forEach((ur: RoleRec) => {
        const code = ur.role?.code || ur.code
        const name = ur.role?.name || ur.name
        if (code) roleCodes.push(code.toUpperCase())
        if (name) roleNames.push(name.toUpperCase())
      })
      here.forEach((ul: LocationRec) => {
        const code = ul.role?.code || ul.code
        const name = ul.role?.name || ul.name
        if (code) roleCodes.push(code.toUpperCase())
        if (name) roleNames.push(name.toUpperCase())
      })

      if (!roleCodes.includes(targetRole) && !roleNames.includes(targetRole)) return false
    }

    // 3. Status match
    if (selectedStatusFilter === 'ACTIVE' && (!u.isActive || u.status !== 'ACTIVE')) return false
    if (selectedStatusFilter === 'INACTIVE' && u.isActive && u.status === 'ACTIVE') return false

    // 4. Search term match
    if (!searchTerm.trim()) return true
    const term = searchTerm.toLowerCase()

    const firstName = u.profile?.firstName || u.profile?.first_name || ''
    const lastName = u.profile?.lastName || u.profile?.last_name || ''
    const fullName = `${firstName} ${lastName}`.toLowerCase()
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
  })

  const isOperationalStaff = (u: UserItem) => {
    const roleCodes: string[] = []
    const roleNames: string[] = []

    const uRecord = u as unknown as Record<string, unknown>
    const uRoleObj = uRecord.role as { name?: string; code?: string } | undefined
    if (uRoleObj?.code) roleCodes.push(uRoleObj.code.toUpperCase())
    if (uRoleObj?.name) roleNames.push(uRoleObj.name.toUpperCase())

    u.userRoles?.forEach((ur: RoleRec) => {
      const code = ur.role?.code || ur.code
      const name = ur.role?.name || ur.name
      if (code) roleCodes.push(code.toUpperCase())
      if (name) roleNames.push(name.toUpperCase())
    })

    u.userLocations?.forEach((ul: LocationRec) => {
      const code = ul.role?.code || ul.code
      const name = ul.role?.name || ul.name
      if (code) roleCodes.push(code.toUpperCase())
      if (name) roleNames.push(name.toUpperCase())
    })

    const isManagementRole =
      roleCodes.some((c) => ['ADMIN', 'SUPER_ADMIN', 'MANAGER'].includes(c)) ||
      roleNames.some((n) =>
        ['PROPERTY ADMIN', 'SUPER ADMIN', 'DEPARTMENT MANAGER', 'ADMINISTRATOR', 'MANAGER'].includes(n),
      )

    if (isManagementRole) return false

    return (
      roleCodes.includes('EMPLOYEE') ||
      roleNames.some((n) => n.includes('OPERATIONAL STAFF') || n.includes('EMPLOYEE') || n.includes('STAFF')) ||
      roleCodes.length === 0
    )
  }
  // Reporting filter (staff and admins): who has someone chosen at this property, and who doesn't.
  const reportingFiltered =
    selectedReportingFilter === 'ALL'
      ? filteredUsers
      : filteredUsers.filter((u) => {
          if (!isOperationalStaff(u) && !isAdminHere(u)) return false
          const reports = !!locHere(u)?.manager
          return selectedReportingFilter === 'REPORTING' ? reports : !reports
        })
  // Designation filter: Operational Staff and Admin roles here that still need a designation.
  const visibleUsers =
    selectedDesignationFilter === 'MISSING'
      ? reportingFiltered.filter((u) => withRolesHere(u).roles?.some(needsDesignation))
      : reportingFiltered

  const columns: ColumnDef<UserItem>[] = [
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
        // One line per role held at this property.
        const pairs: Array<{ deptName?: string | undefined; catName?: string | undefined; isAdmin?: boolean }> = []
        // Same order as the Role column.
        const roles = withRolesHere(row.original).roles || []
        if (roles.length > 0) {
          // Every role gets a row (even without a department), so rows line up with the roles.
          for (const r of roles) {
            pairs.push({
              deptName: r.departmentLabel || r.department?.name || '—',
              catName: r.jobCategory?.name,
              isAdmin: (r.roleCode || '').toUpperCase() === 'ADMIN',
            })
          }
          return <DepartmentCell pairs={pairs} rows={roles.length > 1} />
        }
        for (const l of rowsHere(row.original)) {
          const deptName = l.department?.name || l.departmentName
          const catName = l.jobCategory?.name || l.jobCategoryName
          if ((deptName || catName) && !pairs.some((p) => p.deptName === deptName && p.catName === catName)) {
            pairs.push({ deptName, catName })
          }
        }
        return <DepartmentCell pairs={pairs} />
      },
    },
    {
      id: 'roles',
      header: 'Role',
      cell: ({ row }) => <RoleDepartmentList user={withRolesHere(row.original)} />,
    },
    {
      id: 'designation',
      header: 'Designation',
      cell: ({ row }) => <DesignationList user={withRolesHere(row.original)} />,
    },
    {
      id: 'reportingManager',
      header: 'Reports To',
      cell: ({ row }) => {
        // One line per role here (lined up with the Department and Role columns): each reports to its own admin.
        const one = (mgr: LocationRec['manager']) => {
          if (!mgr) return <span className="text-xs italic text-gray-400">Not reporting</span>
          const mgrProfile = mgr.profile || {}
          const mgrName =
            `${mgrProfile.firstName || mgrProfile.first_name || ''} ${mgrProfile.lastName || mgrProfile.last_name || ''}`.trim() ||
            mgr.username ||
            'Admin'
          const mgrCode = mgrProfile.employeeCode || mgrProfile.employee_code
          return (
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[11px] font-bold text-amber-800">
                {mgrName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-gray-900 dark:text-white">{mgrName}</p>
                {mgrCode && <p className="font-mono text-[10px] text-gray-400">{mgrCode}</p>}
              </div>
            </div>
          )
        }
        const entries = roleReportsHere(row.original)
        if (entries.length <= 1) return one(entries[0]?.manager ?? locHere(row.original)?.manager)
        return (
          <div className={ROLE_ROWS_CLASS}>
            {entries.map((e) => (
              <div key={roleKey(e.role)} className={ROLE_ROW_CLASS}>
                {one(e.manager)}
              </div>
            ))}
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
        return (
          <div className="text-right">
            {canUpdateEmployee ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 hover:border-[#005390] hover:bg-[#005390]/10 hover:text-[#005390] transition-colors cursor-pointer shadow-2xs dark:bg-gray-800 dark:border-gray-700 dark:text-gray-200"
                  title="Actions"
                >
                  <MoreVertical className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-56 rounded-2xl p-1.5 shadow-xl border border-gray-100 bg-white dark:bg-slate-900 dark:border-gray-800"
                >
                  <DropdownMenuItem
                    onClick={() => navigate(`/admin/employees/details/${u.id}`)}
                    className="flex items-center gap-2 text-xs font-semibold cursor-pointer rounded-xl px-3 py-2 text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#005390]" />
                    View Profile
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => navigate(`/admin/employees/edit/${u.id}`)}
                    className="flex items-center gap-2 text-xs font-semibold cursor-pointer rounded-xl px-3 py-2 text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                  >
                    <Edit className="h-3.5 w-3.5 text-[#005390]" />
                    Edit Profile
                  </DropdownMenuItem>

                  {(isOperationalStaff(u) || isAdminHere(u)) && (
                    <DropdownMenuItem
                      onClick={() => {
                        setSelectedUserForManager(u)
                        setDraftReports(
                          Object.fromEntries(roleReportsHere(u).map((e) => [roleKey(e.role), e.managerId])),
                        )
                      }}
                      className="flex items-center gap-2 text-xs font-semibold cursor-pointer rounded-xl px-3 py-2 text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                    >
                      <UserCheck className="h-3.5 w-3.5 text-[#005390]" />
                      Set reports to
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 hover:border-[#005390] hover:bg-[#005390]/10 hover:text-[#005390] transition-colors cursor-pointer shadow-2xs dark:bg-gray-800 dark:border-gray-700 dark:text-gray-200"
                  title="Actions"
                >
                  <MoreVertical className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-56 rounded-2xl p-1.5 shadow-xl border border-gray-100 bg-white dark:bg-slate-900 dark:border-gray-800"
                >
                  <DropdownMenuItem
                    onClick={() => navigate(`/admin/employees/details/${u.id}`)}
                    className="flex items-center gap-2 text-xs font-semibold cursor-pointer rounded-xl px-3 py-2 text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#005390]" />
                    View Profile
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      {/* ── Page Header ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-5 shadow-2xs">
        <div>
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 dark:text-white">
            <UserCheck className="w-5 h-5 text-[#005390]" />
            Employee Directory
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage employee profiles, assigned properties, and module access permissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            icon={<Network className="w-4 h-4" />}
            onClick={() => navigate('/admin/employees/hierarchy')}
          >
            Reporting Hierarchy
          </Button>
          {canCreateEmployee && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => navigate('/admin/employees/create')}
            >
              Add Employee
            </Button>
          )}
        </div>
      </div>

      {/* ── Main Data Table ─────────────────────────────────────────────────── */}
      <DataTable
        columns={columns}
        data={visibleUsers}
        isLoading={isLoading}
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search employees by name, code, phone, or email..."
        onRowClick={(u) => navigate(`/admin/employees/details/${u.id}`)}
        filterActions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={selectedDepartmentFilter || 'ALL'}
              onValueChange={(val) => {
                setSelectedDepartmentFilter(val || 'ALL')
                setSelectedJobCategoryFilter('ALL')
              }}
            >
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 cursor-pointer shadow-2xs w-auto">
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

            <Select
              value={selectedJobCategoryFilter || 'ALL'}
              onValueChange={(val) => setSelectedJobCategoryFilter(val || 'ALL')}
            >
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 cursor-pointer shadow-2xs w-auto">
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

            <Select value={selectedRoleFilter || 'ALL'} onValueChange={(val) => setSelectedRoleFilter(val || 'ALL')}>
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 cursor-pointer shadow-2xs w-auto">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All roles</SelectItem>
                {roles
                  .filter((role) => (role.code || '').toUpperCase() !== 'SUPER_ADMIN')
                  .map((role) => (
                    <SelectItem key={role.id} value={role.code || role.name}>
                      {role.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>

            <Select
              value={selectedStatusFilter || 'ALL'}
              onValueChange={(val) => setSelectedStatusFilter(val || 'ALL')}
            >
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 cursor-pointer shadow-2xs w-auto">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={selectedReportingFilter || 'ALL'}
              onValueChange={(val) => setSelectedReportingFilter(val || 'ALL')}
            >
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 cursor-pointer shadow-2xs w-auto">
                <SelectValue placeholder="Reports to: any" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Reports to: any</SelectItem>
                <SelectItem value="NOT_REPORTING">Not reporting</SelectItem>
                <SelectItem value="REPORTING">Reporting to someone</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={selectedDesignationFilter || 'ALL'}
              onValueChange={(val) => setSelectedDesignationFilter(val || 'ALL')}
            >
              <SelectTrigger className="h-9 rounded-xl border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 dark:border-gray-700 dark:bg-slate-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 cursor-pointer shadow-2xs w-auto">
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

      {/* ── Reports To Modal ───────────────────────────────────────────────────── */}
      {selectedUserForManager && (
        <Dialog open={!!selectedUserForManager} onOpenChange={(open) => !open && setSelectedUserForManager(null)}>
          <DialogContent className="sm:max-w-md rounded-2xl p-6 bg-white dark:bg-slate-900 border border-gray-100 dark:border-gray-800 shadow-xl">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#005390]" />
                Reports to
              </DialogTitle>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Who{' '}
                <strong className="text-gray-800 dark:text-gray-200">
                  {selectedUserForManager.profile?.firstName} {selectedUserForManager.profile?.lastName || ''}
                </strong>{' '}
                reports to at this property, for each department they work in. Choose &ldquo;Not reporting&rdquo; where
                they don&apos;t report to anyone.
              </p>
            </DialogHeader>

            <div className="space-y-4 py-3">
              {/* Employee Summary Card */}
              <div className="p-3 bg-[#005390]/5 dark:bg-slate-800 rounded-xl border border-[#005390]/10 dark:border-gray-700 flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-500">Employee Code:</span>
                  <span className="font-mono font-bold text-[#005390]">
                    {selectedUserForManager.profile?.employeeCode || 'N/A'}
                  </span>
                </div>
              </div>

              {/* One Reports to per role here: each department can report to a different admin. */}
              {roleReportsHere(selectedUserForManager).map(({ role }) => {
                const key = roleKey(role)
                const isAdminRole = (role.roleCode || '').toUpperCase() === 'ADMIN'
                // An Admin role can also report to a Super Admin; no one reports to themselves.
                const choices: Array<{
                  id: string
                  name: string
                  employeeCode: string | null
                  isSuperAdmin?: boolean
                }> = (isAdminRole ? (adminManagerInfo?.admins ?? []) : propertyAdmins).filter(
                  (m) => m.id !== selectedUserForManager.id,
                )
                const current = draftReports[key] || ''
                return (
                  <div key={key}>
                    <Label
                      htmlFor={`reporting-manager-${key}`}
                      className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1"
                    >
                      {roleTitleOf(role)}
                      {role.designation?.name ? ` · ${role.designation.name}` : ''}
                      <span className="ml-1.5 font-medium text-gray-500">
                        {[role.departmentLabel || role.department?.name, role.jobCategory?.name]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </Label>
                    <p className="mb-1.5 text-[11px] text-gray-500">
                      {isAdminRole ? 'A Super Admin or Admin of this property' : 'An Admin of this property'}
                    </p>
                    <Select
                      value={current || 'unassigned'}
                      onValueChange={(val) =>
                        setDraftReports((prev) => ({ ...prev, [key]: val === 'unassigned' ? '' : val || '' }))
                      }
                    >
                      <SelectTrigger
                        id={`reporting-manager-${key}`}
                        className="w-full h-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-slate-800 py-2.5 px-3 text-xs text-gray-900 dark:text-gray-100 focus:outline-none focus:border-[#005390] focus:ring-2 focus:ring-[#005390]/20 font-medium shadow-2xs"
                      >
                        <SelectValue placeholder="Not reporting" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">Not reporting</SelectItem>
                        {choices.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name}
                            {m.employeeCode ? ` (${m.employeeCode})` : ''}
                            {m.isSuperAdmin ? ' · Super Admin' : ''}
                          </SelectItem>
                        ))}
                        {current && !choices.some((m) => m.id === current) && (
                          <SelectItem value={current}>Someone no longer available</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                )
              })}
            </div>

            <DialogFooter className="flex gap-2 justify-end pt-2">
              <Button
                variant="cancel"
                type="button"
                onClick={() => setSelectedUserForManager(null)}
                disabled={isSavingManager}
              >
                Cancel
              </Button>
              <Button variant="primary" type="button" isLoading={isSavingManager} onClick={handleSaveReportingManager}>
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
