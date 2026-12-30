import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TaskAssignmentInput } from '@/lib/types/taskChecklist'

const person = (id: string, first: string, roleCode: string, departmentId: string, label: string) => ({
  id,
  isActive: true,
  profile: { firstName: first, lastName: 'Test' },
  roles: [
    {
      roleCode,
      label,
      roleName: label,
      departmentId,
      department: { id: departmentId },
      designation: roleCode === 'ADMIN' ? { name: label, departmentId } : null,
      jobCategory: null,
    },
  ],
})

vi.mock('@/hooks/react-query/rbac', () => ({
  useDepartmentsQuery: () => ({
    data: [
      { id: 'hk', name: 'Housekeeping', code: 'HK' },
      { id: 'sec', name: 'Security', code: 'SEC' },
    ],
  }),
}))
vi.mock('@/hooks/react-query/user', () => ({
  useUsersQuery: () => ({
    isLoading: false,
    data: [
      person('u1', 'Asha', 'ADMIN', 'hk', 'Housekeeping Manager'),
      person('u2', 'Ben', 'OPERATIONAL_STAFF', 'hk', 'Cleaner'),
      person('u3', 'Chitra', 'OPERATIONAL_STAFF', 'sec', 'Guard'),
    ],
  }),
}))

import { AssignmentsSection } from './AssignmentsSection'

let latest: TaskAssignmentInput[] = []
const pick = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: /Show employees from|Choose departments|Housekeeping|Security/ }))
  fireEvent.click(screen.getByRole('checkbox', { name }))
}

function Harness({ defaultDepartmentIds = [] }: { defaultDepartmentIds?: string[] }) {
  const [value, setValue] = useState<TaskAssignmentInput[]>([])
  return (
    <AssignmentsSection
      defaultDepartmentIds={defaultDepartmentIds}
      value={value}
      onChange={(next) => {
        latest = next
        setValue(next)
      }}
    />
  )
}

describe('AssignmentsSection', () => {
  afterEach(cleanup)

  it('lists nobody until a department is chosen, then shows its people with role tags', () => {
    render(<Harness />)
    expect(screen.getByText(/Choose one or more departments/)).toBeTruthy()
    expect(screen.queryByText('Asha Test')).toBeNull()

    pick('Housekeeping')

    expect(screen.getByText('Asha Test')).toBeTruthy()
    expect(screen.getByText('Ben Test')).toBeTruthy()
    expect(screen.queryByText('Chitra Test')).toBeNull()
    expect(screen.getByText('Admin · Housekeeping Manager')).toBeTruthy()
    expect(screen.getByText('Staff · Cleaner')).toBeTruthy()
  })

  it('starts on the checklist department and selects everyone with Select all', () => {
    render(<Harness defaultDepartmentIds={['hk']} />)
    expect(screen.getByText('Asha Test')).toBeTruthy()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all employees' }))
    expect(latest).toEqual([
      { targetType: 'ADMIN', userId: 'u1', completionMode: 'EACH' },
      { targetType: 'USER', userId: 'u2', completionMode: 'EACH' },
    ])

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all employees' }))
    expect(latest).toEqual([])
  })

  it('lists the people of every chosen department', () => {
    render(<Harness defaultDepartmentIds={['hk']} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ben Test' }))
    pick('Security')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chitra Test' }))
    expect(latest.map((a) => (a.targetType === 'USER' ? a.userId : a.targetType))).toEqual(['u2', 'u3'])
  })

  it('assigns the whole department as one row, replacing individual picks', () => {
    render(<Harness defaultDepartmentIds={['hk']} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ben Test' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Whole department/ }))
    expect(latest).toEqual([{ targetType: 'DEPARTMENT', departmentId: 'hk', completionMode: 'EACH' }])
  })
})
