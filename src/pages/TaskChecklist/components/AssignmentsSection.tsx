import { Users, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { useDepartmentsQuery } from '@/hooks/react-query/rbac'
import { useUsersQuery } from '@/hooks/react-query/user'
import type { TaskAssignmentInput, TaskCompletionMode } from '@/lib/types/taskChecklist'
import { cn } from '@/lib/utils'
import { personName } from '../constants'
import { useDepartmentMembers, type DepartmentMember } from '../useDepartmentMembers'
import { AssignmentsEditor } from './AssignmentsEditor'

const isPerson = (a: TaskAssignmentInput): a is Extract<TaskAssignmentInput, { targetType: 'ADMIN' | 'USER' }> =>
  a.targetType === 'ADMIN' || a.targetType === 'USER'

/**
 * Who gets the checklist. Choose a department here (it starts on the checklist's own department but is
 * independent of it): its people are listed with their role to tick, or the whole department can be
 * assigned, which also covers future joiners. Switch department to add people from another one; everyone
 * picked stays selected. An admin's team can be added below.
 */
export function AssignmentsSection({
  defaultDepartmentId,
  value,
  onChange,
  lockedDepartmentId,
}: {
  /** The department shown first (the checklist's own). */
  defaultDepartmentId?: string | null | undefined
  value: TaskAssignmentInput[]
  onChange: (next: TaskAssignmentInput[]) => void
  /** A department admin can only assign inside their own department. */
  lockedDepartmentId?: string | null
}) {
  const { data: departments = [] } = useDepartmentsQuery()
  const { data: users = [] } = useUsersQuery()
  const [viewId, setViewId] = useState<string>(lockedDepartmentId ?? defaultDepartmentId ?? '')
  const [search, setSearch] = useState('')
  const { members, isLoading } = useDepartmentMembers(viewId || null)

  const nameOf = useMemo(() => {
    const map = new Map(users.map((u) => [u.id, personName(u) || u.email || u.username || u.id]))
    return (id: string) => map.get(id) ?? 'Unknown person'
  }, [users])
  const deptName = (id: string) => departments.find((d) => d.id === id)?.name ?? 'Department'

  const teamRows = value.filter((a) => a.targetType === 'TEAM')
  const pickRows = value.filter((a) => a.targetType !== 'TEAM')
  const wholeRow = pickRows.find((a) => a.targetType === 'DEPARTMENT' && a.departmentId === viewId)
  const whole = !!wholeRow
  const pickedIds = new Set(pickRows.filter(isPerson).map((a) => a.userId))

  const setPicks = (next: TaskAssignmentInput[]) => onChange([...next, ...teamRows])
  const without = (ids: Set<string>) => pickRows.filter((a) => !(isPerson(a) && ids.has(a.userId)))
  const personRow = (m: DepartmentMember): TaskAssignmentInput => ({
    targetType: m.isAdmin ? 'ADMIN' : 'USER',
    userId: m.id,
    completionMode: 'EACH',
  })

  const toggleMember = (m: DepartmentMember, on: boolean) =>
    setPicks(on ? [...without(new Set([m.id])), personRow(m)] : without(new Set([m.id])))
  const allPicked = members.length > 0 && members.every((m) => pickedIds.has(m.id))
  const toggleAll = (on: boolean) => {
    const ids = new Set(members.map((m) => m.id))
    setPicks(on ? [...without(ids), ...members.map(personRow)] : without(ids))
  }
  const toggleWhole = (on: boolean) => {
    if (!viewId) return
    const ids = new Set(members.map((m) => m.id))
    const rest = pickRows.filter((a) => !(a.targetType === 'DEPARTMENT' && a.departmentId === viewId))
    // The department row covers its people, so their individual rows go
    setPicks(
      on
        ? [
            ...rest.filter((a) => !(isPerson(a) && ids.has(a.userId))),
            { targetType: 'DEPARTMENT', departmentId: viewId, completionMode: 'EACH' },
          ]
        : rest,
    )
  }
  const setWholeMode = (completionMode: TaskCompletionMode) =>
    setPicks(
      pickRows.map((a) => (a.targetType === 'DEPARTMENT' && a.departmentId === viewId ? { ...a, completionMode } : a)),
    )

  const shown = members.filter((m) => m.name.toLowerCase().includes(search.trim().toLowerCase()))
  const selectableDepartments = departments.filter((d) => !lockedDepartmentId || d.id === lockedDepartmentId)

  const chips = [
    ...pickRows.map((a, index) => ({
      key: `${index}`,
      label:
        a.targetType === 'DEPARTMENT'
          ? `${deptName(a.departmentId)} · whole department`
          : isPerson(a)
            ? nameOf(a.userId)
            : '',
      remove: () => setPicks(pickRows.filter((_, i) => i !== index)),
    })),
  ]

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-3 py-3">
          <label htmlFor="tc-assign-dept" className="mb-1 block text-xs font-semibold text-gray-700">
            Department
          </label>
          <NativeSelect
            id="tc-assign-dept"
            className="w-full sm:max-w-sm"
            value={viewId}
            onChange={(e) => {
              setViewId(e.target.value)
              setSearch('')
            }}
          >
            <NativeSelectOption value="">Choose a department…</NativeSelectOption>
            {selectableDepartments.map((d) => (
              <NativeSelectOption key={d.id} value={d.id}>
                {d.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>

        {!viewId ? (
          <p className="p-3 text-xs text-gray-500">
            Choose a department to see its employees and pick who gets this checklist.
          </p>
        ) : isLoading ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-8 rounded-lg" />
            ))}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-3 py-2.5">
              <span className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                <Users className="size-4 text-[#005390]" />
                Employees in {deptName(viewId)}
                <span className="text-xs font-normal text-gray-500">({members.length})</span>
              </span>
              <span className="flex flex-wrap items-center gap-2 text-xs text-gray-700">
                <Checkbox id="tc-whole-dept" checked={whole} onCheckedChange={(c) => toggleWhole(c === true)} />
                <label htmlFor="tc-whole-dept">Whole department (includes future joiners)</label>
                {whole && (
                  <NativeSelect
                    size="sm"
                    aria-label="Who completes it"
                    value={wholeRow?.completionMode ?? 'EACH'}
                    onChange={(e) => setWholeMode(e.target.value as TaskCompletionMode)}
                  >
                    <NativeSelectOption value="EACH">Each person</NativeSelectOption>
                    <NativeSelectOption value="SHARED">Any one of them</NativeSelectOption>
                  </NativeSelect>
                )}
              </span>
            </div>

            {members.length === 0 ? (
              <p className="p-3 text-xs text-gray-500">No one is posted in this department at this property yet.</p>
            ) : (
              <>
                <div className="flex items-center gap-3 border-b border-gray-100 px-3 py-2">
                  <Input
                    className="h-8 max-w-56"
                    placeholder="Search employees"
                    aria-label="Search employees"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <span className="flex items-center gap-2 text-xs text-gray-700">
                    <Checkbox
                      id="tc-all-members"
                      checked={whole || allPicked}
                      disabled={whole}
                      onCheckedChange={(c) => toggleAll(c === true)}
                    />
                    <label htmlFor="tc-all-members">Select all employees</label>
                  </span>
                </div>
                <ul className="max-h-60 divide-y divide-gray-50 overflow-y-auto">
                  {shown.map((m) => (
                    <li key={m.id} className={cn('flex items-center gap-3 px-3 py-2', whole && 'opacity-60')}>
                      <Checkbox
                        id={`tc-member-${m.id}`}
                        checked={whole || pickedIds.has(m.id)}
                        disabled={whole}
                        onCheckedChange={(c) => toggleMember(m, c === true)}
                      />
                      <label htmlFor={`tc-member-${m.id}`} className="min-w-0 flex-1 truncate text-sm text-gray-800">
                        {m.name}
                      </label>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                          m.isAdmin ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700',
                        )}
                      >
                        {m.isAdmin ? 'Admin' : 'Staff'} · {m.roleLabel}
                      </span>
                    </li>
                  ))}
                  {shown.length === 0 && (
                    <li className="px-3 py-3 text-xs text-gray-500">No one matches “{search}”.</li>
                  )}
                </ul>
              </>
            )}
          </>
        )}
      </div>

      {chips.length > 0 && (
        <div>
          <h4 className="mb-1.5 text-xs font-semibold tracking-wide text-gray-500 uppercase">
            Selected ({chips.length})
          </h4>
          <ul className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
            {chips.map((chip) => (
              <li
                key={chip.key}
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pr-1 pl-2.5 text-xs text-slate-700"
              >
                {chip.label}
                <button
                  type="button"
                  aria-label={`Remove ${chip.label}`}
                  onClick={chip.remove}
                  className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-2">
        <h4 className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Or assign an admin's team</h4>
        <AssignmentsEditor
          value={teamRows}
          onChange={(next) => onChange([...pickRows, ...next])}
          allowedTargets={['TEAM']}
          addLabel="Add a team"
        />
      </div>
    </div>
  )
}
