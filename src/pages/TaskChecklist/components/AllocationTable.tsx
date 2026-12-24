import { cn } from '@/lib/utils'
import { EmptyChart } from '@/pages/Dashboard/components/shared'
import { RateBar } from './dashboardShared'
import type { TaskAllocationRow } from '@/lib/types/taskChecklist'
import { TH } from './dashboardUtils'

export function AllocationTable({ rows }: { rows: TaskAllocationRow[] }) {
  if (rows.length === 0) return <EmptyChart className="m-5" message="No staff or team tasks in this period" />
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80">
            <th className={cn(TH, 'px-5')}>Individual / team</th>
            <th className={cn(TH, 'text-center')}>Assigned</th>
            <th className={cn(TH, 'text-center')}>Completed</th>
            <th className={cn(TH, 'text-center')}>Pending</th>
            <th className={cn(TH, 'text-center')}>Overdue</th>
            <th className={cn(TH, 'w-56 px-5')}>Completion rate</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm">
          {rows.map((s) => (
            <tr key={`${s.kind}:${s.id ?? s.name}`} className="transition hover:bg-slate-50">
              <td className="px-5 py-3.5">
                <span className="font-semibold text-slate-900">{s.name}</span>
                <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                  {s.kind}
                </span>
              </td>
              <td className="px-4 py-3.5 text-center font-medium tabular-nums">{s.total}</td>
              <td className="px-4 py-3.5 text-center font-bold text-[#10B981] tabular-nums">{s.completed}</td>
              <td className="px-4 py-3.5 text-center font-semibold text-[#F59E0B] tabular-nums">{s.pending}</td>
              <td className="px-4 py-3.5 text-center font-bold text-[#F43F5E] tabular-nums">{s.overdue + s.missed}</td>
              <td className="px-5 py-3.5">
                <RateBar rate={s.completionRate} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
