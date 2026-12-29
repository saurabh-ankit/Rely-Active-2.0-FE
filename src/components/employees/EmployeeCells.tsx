import { format, isValid, parseISO } from 'date-fns'
import { Mail, Phone } from 'lucide-react'
import type { UserItem, UserRoleSummary } from '@/lib/types'
import { cn } from '@/lib/utils'
import { needsDesignation } from '@/utils/designation'
import { roleTitleOf } from './roleTitle'

/** Shared table cells for the global and property-wise employee directories. */

interface NamedRole {
  name?: string | null
  code?: string | null
}

export interface EmployeeRole {
  name: string
  code: string
  /** The role's designation ("Driver"), shown beside the role where asked. */
  designation?: string | undefined
}

/** The role's designation: the chosen one, else (older roles) the role's own name. */
const designationNameOf = (r: UserRoleSummary) => {
  if (r.designation?.name) return r.designation.name
  const own = (r.roleName || '').trim()
  return own && own.toLowerCase() !== roleTitleOf(r).toLowerCase() ? own : ''
}

/**
 * Every distinct role on a user. Roles can come from the user itself, userRoles or userLocations,
 * so all three are merged and de-duplicated by name.
 */
const getEmployeeRoles = (user: UserItem): EmployeeRole[] => {
  // The API's grouped roles: the role ("Operational Staff") and its designation ("Driver").
  if (user.roles?.length) {
    const seen = new Set<string>()
    return user.roles
      .map((r) => ({
        name: roleTitleOf(r),
        code: (r.roleCode || '').toUpperCase(),
        designation: designationNameOf(r) || undefined,
      }))
      .filter((r) => {
        const key = `${r.name}|${r.designation || ''}`.toLowerCase()
        return r.name && !seen.has(key) && seen.add(key)
      })
  }
  const byName = new Map<string, EmployeeRole>()
  const add = (role?: NamedRole | null, fallback?: Record<string, unknown>) => {
    const name = (role?.name || role?.code || (fallback?.name as string) || (fallback?.code as string) || '').trim()
    if (!name || typeof name !== 'string') return
    const code = (role?.code || (fallback?.code as string) || name).toUpperCase()
    if (!byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), { name, code })
  }
  add((user as unknown as { role?: NamedRole }).role)
  user.userRoles?.forEach((ur) => add(ur.role, ur as unknown as Record<string, unknown>))
  user.userLocations?.forEach((ul) => add((ul as { role?: NamedRole }).role, ul as unknown as Record<string, unknown>))
  if (user.isCrmUser && !byName.has('crm user')) {
    byName.set('crm_user_tag', { name: 'CRM User', code: 'CRM_USER' })
  }
  return Array.from(byName.values())
}

const ROLE_STYLES: Record<string, string> = {
  SUPER_ADMIN: 'border-rose-200 bg-rose-50 text-rose-700',
  ADMIN: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  MANAGER: 'border-amber-200 bg-amber-50 text-amber-800',
  EMPLOYEE: 'border-sky-200 bg-sky-50 text-sky-700',
  DOCTOR: 'border-teal-200 bg-teal-50 text-teal-700',
  NURSE: 'border-pink-200 bg-pink-50 text-pink-700',
  CAREGIVER: 'border-violet-200 bg-violet-50 text-violet-700',
}

const ROLE_DOTS: Record<string, string> = {
  SUPER_ADMIN: 'bg-rose-500',
  ADMIN: 'bg-indigo-500',
  MANAGER: 'bg-amber-500',
  EMPLOYEE: 'bg-sky-500',
  DOCTOR: 'bg-teal-500',
  NURSE: 'bg-pink-500',
  CAREGIVER: 'bg-violet-500',
}

/** Custom roles get a stable colour from this palette, picked by their name. */
const FALLBACK_STYLES = [
  ['border-lime-200 bg-lime-50 text-lime-800', 'bg-lime-500'],
  ['border-cyan-200 bg-cyan-50 text-cyan-700', 'bg-cyan-500'],
  ['border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700', 'bg-fuchsia-500'],
  ['border-emerald-200 bg-emerald-50 text-emerald-700', 'bg-emerald-500'],
  ['border-slate-200 bg-slate-100 text-slate-700', 'bg-slate-500'],
] as const

const roleStyle = (role: EmployeeRole): [string, string] => {
  const known = ROLE_STYLES[role.code]
  if (known) return [known, ROLE_DOTS[role.code]!]
  const hash = Array.from(role.name).reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  const [chip, dot] = FALLBACK_STYLES[hash % FALLBACK_STYLES.length]!
  return [chip, dot]
}

/** The small "ADMIN" tag shown beside an Admin role's department. */
export const AdminTag = () => (
  <span className="whitespace-nowrap rounded bg-indigo-600 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white">
    Admin
  </span>
)

/** Shown beside an outsourced R&M or Concierge role. */
export const OutsourcedTag = ({ agencyName }: { agencyName?: string | null }) => (
  <span className="whitespace-nowrap rounded border border-orange-200 bg-orange-50 px-1.5 py-px text-[10px] font-semibold text-orange-800">
    Outsourced{agencyName ? ` · ${agencyName}` : ''}
  </span>
)

/** Shown beside a role that still needs a designation. */
export const DesignationMissingTag = () => (
  <span
    className="whitespace-nowrap rounded bg-amber-100 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-amber-800"
    title="Edit this person to choose a designation"
  >
    Designation missing
  </span>
)

/** A role badge (with its designation when asked). */
const RoleChip = ({ role, withDesignation = false }: { role: EmployeeRole; withDesignation?: boolean }) => {
  const [chip, dot] = roleStyle(role)
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        chip,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />
      {role.name}
      {withDesignation && role.designation && <span className="font-medium opacity-80">· {role.designation}</span>}
    </span>
  )
}

/** The person's role badges; withDesignation adds each role's designation ("Operational Staff · Driver"). */
export const RoleBadges = ({ user, withDesignation = false }: { user: UserItem; withDesignation?: boolean }) => {
  const all = getEmployeeRoles(user)
  // Without designations, two Operational Staff roles are one badge.
  const roles = withDesignation ? all : all.filter((r, i) => all.findIndex((x) => x.name === r.name) === i)
  if (roles.length === 0) return <span className="text-xs text-gray-400">No role</span>
  return (
    <div className="flex flex-wrap gap-1.5">
      {roles.map((role) => (
        <RoleChip key={`${role.name}|${role.designation || ''}`} role={role} withDesignation={withDesignation} />
      ))}
    </div>
  )
}

/**
 * One row per role, the same height in the Department, Role and Properties columns, so a
 * person's roles line up across the columns (row 2 is the same role in each).
 */
export const ROLE_ROW_CLASS = 'flex h-10 min-w-0 items-center'
export const ROLE_ROWS_CLASS = 'flex flex-col gap-1.5'

/** The Role column: the role itself (Operational Staff, Admin, Doctor, ...), one per row (see ROLE_ROW_CLASS). */
export const RoleDepartmentList = ({ user }: { user: UserItem }) => {
  const roles = user.roles || []
  if (roles.length <= 1)
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <RoleBadges user={user} />
        {roles[0]?.outsourced && <OutsourcedTag />}
      </div>
    )
  return (
    <div className={ROLE_ROWS_CLASS}>
      {roles.map((r, i) => (
        <div key={r.departmentId || `${r.label}-${i}`} className={`${ROLE_ROW_CLASS} gap-1.5`}>
          <RoleChip role={{ name: roleTitleOf(r), code: (r.roleCode || '').toUpperCase() }} />
          {r.outsourced && <OutsourcedTag />}
        </div>
      ))}
    </div>
  )
}

const DesignationText = ({ role }: { role: UserRoleSummary }) => {
  if (needsDesignation(role)) return <DesignationMissingTag />
  const name = designationNameOf(role)
  return name ? (
    <span className="text-xs font-medium text-gray-800 dark:text-gray-200">{name}</span>
  ) : (
    <span className="text-xs text-gray-400">—</span>
  )
}

/** The Designation column: each role's designation, lined up with the Role column. */
export const DesignationList = ({ user }: { user: UserItem }) => {
  const roles = user.roles || []
  if (roles.length === 0) return <span className="text-xs text-gray-400">—</span>
  if (roles.length === 1) return <DesignationText role={roles[0]!} />
  return (
    <div className={ROLE_ROWS_CLASS}>
      {roles.map((r, i) => (
        <div key={r.departmentId || `${r.label}-${i}`} className={ROLE_ROW_CLASS}>
          <DesignationText role={r} />
        </div>
      ))}
    </div>
  )
}

const AVATAR_TONES = [
  'bg-sky-100 text-sky-700',
  'bg-violet-100 text-violet-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-teal-100 text-teal-700',
]

const getEmployeeName = (u: UserItem) => {
  const first = u.profile?.firstName || u.profile?.first_name || ''
  const last = u.profile?.lastName || u.profile?.last_name || ''
  return `${first} ${last}`.trim() || u.username || 'System User'
}

/** Avatar, full name and employee code. */
export const EmployeeIdentity = ({ user }: { user: UserItem }) => {
  const name = getEmployeeName(user)
  const code = user.profile?.employeeCode || user.profile?.employee_code
  const initials = name
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const tone = AVATAR_TONES[name.length % AVATAR_TONES.length]
  return (
    <div className="flex min-w-[200px] items-center gap-3">
      <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold', tone)}>
        {initials}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{name}</p>
        <p className="font-mono text-[11px] text-gray-400">{code || `@${user.username ?? ''}`}</p>
      </div>
    </div>
  )
}

export const EmployeeContact = ({ user }: { user: UserItem }) => {
  const phone = user.phone || user.profile?.phone
  if (!user.email && !phone) return <span className="text-xs text-gray-400">—</span>
  return (
    <div className="space-y-0.5 text-xs">
      {user.email && (
        <p className="flex items-center gap-1.5 text-gray-700 dark:text-gray-200">
          <Mail className="h-3 w-3 shrink-0 text-gray-400" />
          {user.email}
        </p>
      )}
      {phone && (
        <p className="flex items-center gap-1.5 text-gray-500">
          <Phone className="h-3 w-3 shrink-0 text-gray-400" />
          {phone}
        </p>
      )}
    </div>
  )
}

export const DepartmentCell = ({
  pairs,
  rows = false,
}: {
  /** isAdmin: the row is an Admin role, shown with an "ADMIN" tag. */
  pairs: Array<{ deptName?: string | undefined; catName?: string | undefined; isAdmin?: boolean | undefined }>
  /** One fixed-height row per role, lined up with the Role column (several roles). */
  rows?: boolean
}) => {
  if (pairs.length === 0) return <span className="text-xs text-gray-400">—</span>
  return (
    <div className={rows ? ROLE_ROWS_CLASS : 'space-y-1.5'}>
      {pairs.map((p, i) => (
        <div key={i} className={rows ? cn(ROLE_ROW_CLASS, 'flex-col items-start justify-center') : undefined}>
          {p.isAdmin ? (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 dark:text-white">
              {p.deptName && p.deptName !== '—' && <span>{p.deptName}</span>}
              <AdminTag />
            </p>
          ) : (
            p.deptName && <p className="text-xs font-semibold text-gray-900 dark:text-white">{p.deptName}</p>
          )}
          {p.catName && <p className="text-[11px] text-gray-500">{p.catName}</p>}
        </div>
      ))}
    </div>
  )
}

export const JoinedDate = ({ user }: { user: UserItem }) => {
  const raw = user.profile?.dateOfJoining || user.profile?.date_of_joining
  if (!raw) return <span className="text-xs text-gray-400">—</span>
  const date = parseISO(raw)
  return (
    <span className="whitespace-nowrap text-xs font-medium text-gray-700 dark:text-gray-300">
      {isValid(date) ? format(date, 'dd MMM yyyy') : raw}
    </span>
  )
}

const isEmployeeActive = (user: UserItem) => user.isActive && user.status === 'ACTIVE'

export const EmployeeStatus = ({ user }: { user: UserItem }) => {
  const active = isEmployeeActive(user)
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        active ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-gray-200 bg-gray-100 text-gray-500',
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-emerald-500' : 'bg-gray-400')} />
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}
