import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useUsersQuery } from '@/hooks/react-query/user'
import { atLocation, getUserDisplayName } from '@/pages/ShiftRoster/utils'
import { cn } from '@/lib/utils'
import type { UserItem } from '@/lib/types'

interface HospitalizationCaregiverPickerProps {
  locationId: string | undefined
  selectedIds: string[]
  onChange: (ids: string[]) => void
  disabled?: boolean
}

/** Medical roles are listed first, in this order; every other role follows alphabetically. */
const MEDICAL_ROLE_ORDER = ['doctor', 'nurse', 'caregiver']

const roleRank = (role: string): number => {
  const index = MEDICAL_ROLE_ORDER.findIndex((r) => role.includes(r))
  return index === -1 ? MEDICAL_ROLE_ORDER.length : index
}

const ALL_ROLES = 'all'

const initials = (name: string) =>
  name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

/** Multi-select list of the property's employees, grouped by role. */
/** The person's role label(s) at this property, lowercased ("nurse", "doctor · admin"); '' if none. */
const getUserRoleLabel = (user: UserItem, locationId: string | null | undefined): string => {
  const scoped = atLocation(user, locationId)
  if (scoped.roles && scoped.roles.length > 0) {
    return scoped.roles
      .map((r) => r.label)
      .filter(Boolean)
      .join(' · ')
      .toLowerCase()
  }
  const fromLocation = scoped.userLocations?.find((ul) => ul.role?.name || ul.role?.code)
  const fromRole = scoped.userRoles?.find((ur) => ur.role?.name || ur.role?.code)
  const label =
    fromLocation?.role?.name || fromLocation?.role?.code || fromRole?.role?.name || fromRole?.role?.code || ''
  return label ? String(label).toLowerCase() : ''
}

export const HospitalizationCaregiverPicker: React.FC<HospitalizationCaregiverPickerProps> = ({
  locationId,
  selectedIds,
  onChange,
  disabled,
}) => {
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState(ALL_ROLES)
  const usersQuery = useUsersQuery(undefined, locationId)

  // Every role with its people (before the role filter / search), medical roles first.
  const allGroups = useMemo(() => {
    const byRole = new Map<string, { id: string; name: string }[]>()
    for (const user of usersQuery.data ?? []) {
      if (user.isActive === false || user.status === 'INACTIVE') continue
      const role = getUserRoleLabel(user, locationId) || 'other'
      byRole.set(role, [...(byRole.get(role) ?? []), { id: user.id, name: getUserDisplayName(user) }])
    }
    return [...byRole.entries()]
      .sort(([a], [b]) => roleRank(a) - roleRank(b) || a.localeCompare(b))
      .map(([role, people]) => ({ role, people: people.sort((a, b) => a.name.localeCompare(b.name)) }))
  }, [usersQuery.data, locationId])

  // A role that no longer exists (e.g. after a refetch) falls back to showing everyone.
  const activeRole = allGroups.some((g) => g.role === roleFilter) ? roleFilter : ALL_ROLES

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase()
    return allGroups
      .filter((g) => activeRole === ALL_ROLES || g.role === activeRole)
      .map(({ role, people }) => ({
        role,
        people: term ? people.filter((p) => `${p.name} ${role}`.toLowerCase().includes(term)) : people,
      }))
      .filter((g) => g.people.length > 0)
  }, [allGroups, activeRole, search])

  const selected = new Set(selectedIds)
  const toggle = (id: string) => onChange(selected.has(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <Input
            className="pl-9"
            placeholder="Search by name or role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={activeRole} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-56" aria-label="Filter by role">
            <SelectValue placeholder="All roles" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_ROLES}>All roles</SelectItem>
            {allGroups.map((g) => (
              <SelectItem key={g.role} value={g.role} className="capitalize">
                {g.role} ({g.people.length})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs font-semibold text-gray-500">
          {selectedIds.length} selected
          {selectedIds.length > 0 && !disabled && (
            <button type="button" className="ml-2 text-primary hover:underline" onClick={() => onChange([])}>
              Clear
            </button>
          )}
        </span>
      </div>

      {usersQuery.isLoading ? (
        <p className="text-sm text-gray-500">Loading employees…</p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-gray-500">No employees found.</p>
      ) : (
        groups.map(({ role, people }) => (
          <div key={role} className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
              {role} <span className="font-normal">({people.length})</span>
            </p>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {people.map((person) => {
                const isSelected = selected.has(person.id)
                return (
                  <button
                    key={person.id}
                    type="button"
                    disabled={disabled}
                    aria-pressed={isSelected}
                    onClick={() => toggle(person.id)}
                    className={cn(
                      'relative flex w-36 shrink-0 flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-colors',
                      isSelected ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-gray-50',
                    )}
                  >
                    {isSelected && (
                      <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-700">
                      {initials(person.name)}
                    </span>
                    <span className="text-sm font-semibold text-gray-900">{person.name}</span>
                    <span className="text-xs capitalize text-gray-500">{role}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))
      )}
    </div>
  )
}
