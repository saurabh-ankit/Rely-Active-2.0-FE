import { useCareTaskAssignmentsQuery } from '@/hooks/react-query/medical'
import type { GroupedCareTaskAssignment } from '@/lib/types/medical'
import { clinicalSubjectId } from '@/lib/clinicalSubject'
import { formatDisplayDate } from '@/lib/utils'
import { StoppedTag } from '../mccd/StoppedTag'
import { useMccdStop } from '../mccd/useMccdStop'

/** The care tasks that were running when the person's death was recorded. */
export const StoppedCareTasks = ({
  residentId,
  familyMemberId,
}: {
  residentId: string
  familyMemberId: string | null
}) => {
  const { isStopped, wasStoppedAt } = useMccdStop(clinicalSubjectId(residentId, familyMemberId))
  const { data } = useCareTaskAssignmentsQuery(
    { residentId, familyMemberId: familyMemberId || 'none', status: 'STOPPED', limit: 200 },
    isStopped,
  )
  // The list comes grouped by task, with one slot for each time of day.
  const tasks = ((data?.data ?? []) as unknown as GroupedCareTaskAssignment[]).flatMap((group) =>
    group.slots
      .filter((slot) => wasStoppedAt((slot as { stoppedAt?: string | null }).stoppedAt))
      .map((slot) => ({
        id: slot.id,
        name: group.task?.careTaskName || 'Care task',
        detail: [slot.time, `from ${formatDisplayDate(slot.startDate)}`, group.carePackage?.packageName]
          .filter(Boolean)
          .join(' · '),
      })),
  )
  if (!tasks.length) return null

  return (
    <section className="space-y-2">
      <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500">Stopped care tasks</h4>
      <ul className="space-y-2">
        {tasks.map((task) => (
          <li
            key={task.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-slate-50 px-3.5 py-2.5 dark:border-gray-800 dark:bg-slate-900"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-gray-900 dark:text-white">{task.name}</p>
              <p className="text-[11px] text-gray-500">{task.detail}</p>
            </div>
            <StoppedTag />
          </li>
        ))}
      </ul>
    </section>
  )
}
