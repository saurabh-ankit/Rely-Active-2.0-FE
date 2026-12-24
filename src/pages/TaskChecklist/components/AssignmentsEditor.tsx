import { Plus, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useDepartmentsQuery } from '@/hooks/react-query/rbac'
import { useUsersQuery } from '@/hooks/react-query/user'
import type { TaskAssignmentInput, TaskAssignmentTarget, TaskCompletionMode } from '@/lib/types/taskChecklist'
import { cn } from '@/lib/utils'
import { personName } from '../constants'

const TARGET_LABELS: Record<TaskAssignmentTarget, string> = {
  DEPARTMENT: 'A whole department',
  ADMIN: 'An admin',
  TEAM: "An admin's team",
  USER: 'One staff member',
}

const blankFor = (targetType: TaskAssignmentTarget, completionMode: TaskCompletionMode): TaskAssignmentInput => {
  switch (targetType) {
    case 'DEPARTMENT':
      return { targetType, departmentId: '', completionMode }
    case 'TEAM':
      return { targetType, managerUserId: '', completionMode }
    default:
      return { targetType, userId: '', completionMode }
  }
}

/** Who a checklist is assigned to: a department, an admin, an admin's team or one person. */
export function AssignmentsEditor({
  value,
  onChange,
  allowedTargets = ['DEPARTMENT', 'ADMIN', 'TEAM', 'USER'],
  lockedDepartmentId,
  addLabel = 'Add assignee',
}: {
  value: TaskAssignmentInput[]
  onChange: (next: TaskAssignmentInput[]) => void
  allowedTargets?: TaskAssignmentTarget[]
  /** A department admin can only assign inside their own department. */
  lockedDepartmentId?: string | null
  addLabel?: string
}) {
  const { data: departments = [] } = useDepartmentsQuery()
  const { data: users = [] } = useUsersQuery()

  const admins = useMemo(() => users.filter((u) => u.roles?.some((r) => r.roleCode === 'ADMIN')), [users])
  const staff = useMemo(() => users.filter((u) => !u.roles?.some((r) => r.roleCode === 'ADMIN')), [users])
  const nameOf = (u: (typeof users)[number]) => personName(u) || u.email || u.username || u.id

  const single = allowedTargets.length === 1
  const set = (index: number, next: TaskAssignmentInput) => onChange(value.map((a, i) => (i === index ? next : a)))
  const idOf = (a: TaskAssignmentInput) =>
    a.targetType === 'DEPARTMENT' ? a.departmentId : a.targetType === 'TEAM' ? a.managerUserId : a.userId

  return (
    <div className="space-y-3">
      {value.map((a, index) => (
        <div
          key={index}
          className={cn(
            'grid gap-2 rounded-xl border border-gray-200 bg-gray-50/60 p-3',
            single ? 'sm:grid-cols-[1.4fr_auto_auto]' : 'sm:grid-cols-[1fr_1.4fr_auto_auto]',
          )}
        >
          {!single && (
            <NativeSelect
              className="w-full"
              aria-label="Assign to"
              value={a.targetType}
              onChange={(e) => set(index, blankFor(e.target.value as TaskAssignmentTarget, a.completionMode))}
            >
              {allowedTargets.map((t) => (
                <NativeSelectOption key={t} value={t}>
                  {TARGET_LABELS[t]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}

          <NativeSelect
            className="w-full"
            aria-label="Who"
            value={idOf(a)}
            onChange={(e) => {
              const id = e.target.value
              if (a.targetType === 'DEPARTMENT') set(index, { ...a, departmentId: id })
              else if (a.targetType === 'TEAM') set(index, { ...a, managerUserId: id })
              else set(index, { ...a, userId: id })
            }}
          >
            <NativeSelectOption value="">Choose…</NativeSelectOption>
            {a.targetType === 'DEPARTMENT' &&
              departments
                .filter((d) => !lockedDepartmentId || d.id === lockedDepartmentId)
                .map((d) => (
                  <NativeSelectOption key={d.id} value={d.id}>
                    {d.name}
                  </NativeSelectOption>
                ))}
            {(a.targetType === 'ADMIN' || a.targetType === 'TEAM' ? admins : staff).map((u) => (
              <NativeSelectOption key={u.id} value={u.id}>
                {nameOf(u)}
              </NativeSelectOption>
            ))}
          </NativeSelect>

          <NativeSelect
            className="w-full"
            aria-label="Who completes it"
            value={a.completionMode}
            disabled={a.targetType === 'ADMIN' || a.targetType === 'USER'}
            onChange={(e) => set(index, { ...a, completionMode: e.target.value as TaskCompletionMode })}
          >
            <NativeSelectOption value="EACH">Each person</NativeSelectOption>
            <NativeSelectOption value="SHARED">Any one of them</NativeSelectOption>
          </NativeSelect>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remove assignee"
            onClick={() => onChange(value.filter((_, i) => i !== index))}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange([...value, blankFor(allowedTargets[0] ?? 'DEPARTMENT', 'EACH')])}
      >
        <Plus className="size-4" /> {addLabel}
      </Button>
    </div>
  )
}
