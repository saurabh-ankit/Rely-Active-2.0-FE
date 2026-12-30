import { Building2, ClipboardCheck, ClipboardList, LayoutDashboard, type LucideIcon } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTaskOccurrencesQuery } from '@/hooks/react-query/taskChecklist'
import { useAuth } from '@/hooks/useAuth'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import { cn } from '@/lib/utils'
import ChecklistsTab from './components/ChecklistsTab'
import DepartmentDashboard from './components/DepartmentDashboard'
import MyTasksTab from './components/MyTasksTab'
import SuperAdminDashboard from './components/SuperAdminDashboard'
import { TaskDialog } from './components/TaskDialog'

interface PageTab {
  value: string
  label: string
  icon: LucideIcon
  content: ReactNode
}

const TaskChecklistPage = () => {
  const { isSuperAdmin } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const myTasks = useResourceAccess(RESOURCE.TASK_CHECKLIST_MY_TASKS)
  const checklists = useResourceAccess(RESOURCE.TASK_CHECKLIST_CHECKLISTS)
  const dashboard = useResourceAccess(RESOURCE.TASK_CHECKLIST_DASHBOARD)

  // My Tasks is only useful to someone who has been given tasks (a Super Admin usually has none), so it stays hidden until then.
  const mine = useTaskOccurrencesQuery({ mine: true, bucket: 'all', page: 1, limit: 1 }, myTasks.canView)
  const hasMyTasks = (mine.data?.pagination.total ?? 0) > 0

  const requested = searchParams.get('tab')
  const taskId = searchParams.get('taskId')

  const tabs = useMemo<PageTab[]>(() => {
    const list: PageTab[] = []
    if (isSuperAdmin) {
      list.push({
        value: 'super-admin',
        label: 'Super Admin Dashboard',
        icon: LayoutDashboard,
        content: <SuperAdminDashboard />,
      })
    }
    // A Super Admin filters by department on their own dashboard; this one is for department admins.
    if (!isSuperAdmin && dashboard.canView) {
      list.push({
        value: 'department',
        label: 'Department Dashboard',
        icon: Building2,
        content: <DepartmentDashboard />,
      })
    }
    if (checklists.canView || dashboard.canView) {
      list.push({ value: 'checklists', label: 'Checklists', icon: ClipboardList, content: <ChecklistsTab /> })
    }
    if (myTasks.canView && hasMyTasks) {
      list.push({ value: 'my-tasks', label: 'My Tasks', icon: ClipboardCheck, content: <MyTasksTab /> })
    }
    return list
  }, [isSuperAdmin, myTasks.canView, hasMyTasks, checklists.canView, dashboard.canView])

  const active = tabs.find((t) => t.value === requested) ?? tabs[0]

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 px-4 py-3 md:h-16 md:flex-row md:items-center md:justify-between md:py-0 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white shadow-sm">
              <ClipboardCheck className="size-5 text-emerald-400" />
            </span>
            <div>
              <h1 className="text-base leading-tight font-bold text-[#0F172A]">Task Checklists &amp; Compliance</h1>
              <p className="text-[11px] leading-tight text-slate-500">Operational Control Center · Multi-Department</p>
            </div>
          </div>
          {tabs.length > 0 && (
            <div
              role="tablist"
              aria-label="Task Checklist sections"
              className="flex items-center gap-1 overflow-x-auto pb-1 sm:gap-2 md:pb-0"
            >
              {tabs.map((tab) => {
                const selected = tab.value === active?.value
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setSearchParams({ tab: tab.value }, { replace: true })}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs whitespace-nowrap transition sm:text-sm',
                      selected
                        ? 'bg-indigo-50 font-semibold text-[#4F46E5]'
                        : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                    )}
                  >
                    <tab.icon className="size-4" />
                    {tab.label}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </header>

      {tabs.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">You do not have access to any part of Task Checklist.</p>
      ) : (
        <div role="tabpanel">{active?.content}</div>
      )}

      {/* Deep link from a notification: ?taskId=… opens that task. */}
      <TaskDialog
        id={taskId}
        mode="auto"
        onClose={() =>
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev)
              next.delete('taskId')
              return next
            },
            { replace: true },
          )
        }
      />
    </div>
  )
}

export default TaskChecklistPage
