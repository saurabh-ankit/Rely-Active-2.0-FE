import { useMemo } from 'react'
import { useUsersQuery } from '@/hooks/react-query/user'
import type { UserItem } from '@/lib/types/user'
import { personName } from './constants'

export interface DepartmentMember {
  id: string
  name: string
  isAdmin: boolean
  /** The role to show beside the name, e.g. "Driver" or an admin's designation. */
  roleLabel: string
}

/** People working in a department at the selected property: its staff, and the admins whose designation belongs to it. */
export function useDepartmentMembers(departmentId: string | null | undefined) {
  const { data: users = [], isLoading } = useUsersQuery()
  const members = useMemo<DepartmentMember[]>(() => {
    if (!departmentId) return []
    const out: DepartmentMember[] = []
    for (const user of users as UserItem[]) {
      if (user.isActive === false || user.isSuperAdmin) continue
      const role = user.roles?.find(
        (r) =>
          r.departmentId === departmentId ||
          r.department?.id === departmentId ||
          r.designation?.departmentId === departmentId,
      )
      if (!role) continue
      const isAdmin = role.roleCode === 'ADMIN'
      out.push({
        id: user.id,
        name: personName(user) || user.email || user.username || user.id,
        isAdmin,
        roleLabel:
          role.designation?.name ||
          role.jobCategory?.name ||
          role.roleName ||
          role.label ||
          (isAdmin ? 'Admin' : 'Staff'),
      })
    }
    // Admins first, then by name
    return out.sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || a.name.localeCompare(b.name))
  }, [users, departmentId])
  return { members, isLoading }
}
