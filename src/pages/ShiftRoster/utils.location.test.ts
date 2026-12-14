import { describe, expect, it } from 'vitest'
import type { UserItem } from '@/lib/types'
import { atLocation, departmentRoleAt, getUserRoleCodes } from './utils'

// Raj Dynamic: at Green Valley he is in Attendance (Operational Staff) and Event (Driver);
// his Gate & Security role ("tester") is at Red Valley only.
const GV = 'loc-green-valley'
const RV = 'loc-red-valley'
const ul = (
  id: string,
  locId: string,
  departmentId: string,
  role: { code: string; name: string },
  roleName?: string,
) => ({
  id,
  userId: 'raj',
  locId,
  departmentId,
  roleName: roleName ?? null,
  role: { id: `r-${role.code}`, ...role },
})
const raj = {
  id: 'raj',
  status: 'ACTIVE',
  isActive: true,
  userLocations: [
    ul('gv-att', GV, 'att', { code: 'OPERATIONAL_STAFF', name: 'Operational Staff' }),
    ul('gv-evt', GV, 'evt', { code: 'OTHER', name: 'Other' }, 'Driver'),
    ul('rv-gate', RV, 'gate', { code: 'OTHER', name: 'Other' }, 'tester'),
  ],
  roles: [
    { label: 'Operational Staff', departmentId: 'att', userLocationIds: { [GV]: 'gv-att' } },
    { label: 'Driver', departmentId: 'evt', userLocationIds: { [GV]: 'gv-evt' } },
    { label: 'tester', departmentId: 'gate', userLocationIds: { [RV]: 'rv-gate' } },
  ],
} as unknown as UserItem

describe('departmentRoleAt', () => {
  it("gives the person's one role in the department at this property", () => {
    expect(departmentRoleAt(raj, GV, 'att')).toEqual({ userLocationId: 'gv-att', label: 'Operational Staff' })
    expect(departmentRoleAt(raj, GV, 'evt')).toEqual({ userLocationId: 'gv-evt', label: 'Driver' })
  })

  it('ignores roles held at other properties', () => {
    expect(departmentRoleAt(raj, GV, 'gate')).toBeNull()
    expect(departmentRoleAt(raj, RV, 'gate')).toEqual({ userLocationId: 'rv-gate', label: 'tester' })
  })

  it('needs both a property and a department', () => {
    expect(departmentRoleAt(raj, null, 'att')).toBeNull()
    expect(departmentRoleAt(raj, GV, '')).toBeNull()
  })
})

describe('atLocation', () => {
  it('keeps only the roles at that property', () => {
    const here = atLocation(raj, GV)
    expect(here.userLocations?.map((u) => u.id)).toEqual(['gv-att', 'gv-evt'])
    expect(here.roles?.map((r) => r.label)).toEqual(['Operational Staff', 'Driver'])
    expect(getUserRoleCodes(here)).not.toContain('tester')
  })

  it('leaves the person unchanged without a property', () => {
    expect(atLocation(raj, null)).toBe(raj)
  })
})
