import type { UpcomingTask } from '@/lib/types/taskChecklist'
import { SCHEDULE_TYPE_LABELS, formatDateTime } from '../constants'

/** What the schedules will create on a later day. */
export default function UpcomingTasks({ tasks, failed }: { tasks: UpcomingTask[]; failed: boolean }) {
  if (failed) return <p className="px-5 py-3 text-xs text-rose-600">Upcoming tasks could not be loaded.</p>
  if (tasks.length === 0) return null

  return (
    <ul className="divide-y divide-slate-100 border-b border-slate-100">
      {tasks.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#0F172A]">{t.checklist.title}</p>
            <p className="text-[11px] text-slate-500">
              {t.department?.name ?? 'No department'} · {SCHEDULE_TYPE_LABELS[t.checklist.scheduleType]} · {t.tasks}{' '}
              {t.tasks === 1 ? 'task' : 'tasks'} · opens {formatDateTime(t.scheduledFor)} · due{' '}
              {formatDateTime(t.dueAt)}
            </p>
          </div>
          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">Upcoming</span>
        </li>
      ))}
    </ul>
  )
}
