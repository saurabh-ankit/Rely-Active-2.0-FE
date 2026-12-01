import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  CalendarPlus,
  CalendarX,
  ChevronRight,
  ClipboardList,
  DoorOpen,
  Dumbbell,
  FileText,
  FlaskConical,
  HandHeart,
  Home,
  IndianRupee,
  PackageCheck,
  PartyPopper,
  Pill,
  Receipt,
  ShoppingCart,
  Stethoscope,
  Ticket,
  TriangleAlert,
  UserCheck,
  UserMinus,
  UserPlus,
  UserRoundCog,
  Utensils,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { DashboardActivity, DashboardActivityModule } from '@/lib/types/dashboard'
import { cn } from '@/lib/utils'
import { timeAgo } from './chartUtils'
import { EmptyChart, Panel } from './shared'

/** Each module's label and colour (icon tile + filter chip). */
const MODULES: Record<DashboardActivityModule, { label: string; tone: string }> = {
  TICKETS: { label: 'Tickets', tone: 'bg-sky-50 text-sky-700' },
  GNS: { label: 'Gate', tone: 'bg-indigo-50 text-indigo-700' },
  BILLING: { label: 'Billing', tone: 'bg-emerald-50 text-emerald-700' },
  RESIDENT: { label: 'Residents', tone: 'bg-violet-50 text-violet-700' },
  MEDICAL: { label: 'Medical', tone: 'bg-rose-50 text-rose-700' },
  FNB: { label: 'Food', tone: 'bg-amber-50 text-amber-700' },
  EVENTS: { label: 'Events', tone: 'bg-fuchsia-50 text-fuchsia-700' },
  INVENTORY: { label: 'Inventory', tone: 'bg-teal-50 text-teal-700' },
  ASSET: { label: 'Assets', tone: 'bg-slate-100 text-slate-700' },
}

const TYPE_ICON: Record<string, LucideIcon> = {
  ticket: Ticket,
  ticket_assigned: UserRoundCog,
  ticket_escalated: TriangleAlert,
  ticket_resolved: UserCheck,
  visitor: DoorOpen,
  payment: IndianRupee,
  invoice: Receipt,
  resident: UserPlus,
  resident_moved: Home,
  resident_moved_out: UserMinus,
  document: FileText,
  amenity: Dumbbell,
  appointment: Stethoscope,
  appointment_cancelled: CalendarX,
  incident: AlertTriangle,
  care_task: HandHeart,
  medication: Pill,
  lab_report: FlaskConical,
  food_order: Utensils,
  event_registration: CalendarPlus,
  event_attended: CalendarCheck,
  event_request: PartyPopper,
  stock: PackageCheck,
  purchase_order: ShoppingCart,
  asset_status: Wrench,
}

const exactTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

/** The latest things done at the property, across every module the user can open. */
export function RecentActivityPanel({ items }: { items: DashboardActivity[] }) {
  const navigate = useNavigate()
  const [filter, setFilter] = useState<DashboardActivityModule | 'ALL'>('ALL')

  // Chips only for modules that have something in the feed.
  const modules = useMemo(() => {
    const present = new Set(items.map((a) => a.module).filter(Boolean))
    return (Object.keys(MODULES) as DashboardActivityModule[]).filter((m) => present.has(m))
  }, [items])
  const shown = filter === 'ALL' ? items : items.filter((a) => a.module === filter)

  return (
    <Panel icon={ClipboardList} title="Recent activity" subtitle={`Latest ${items.length || ''} across all modules`}>
      {items.length === 0 ? (
        <EmptyChart message="No activity yet" />
      ) : (
        <>
          {modules.length > 1 && (
            <div className="-mt-1 mb-2 flex flex-wrap gap-1.5">
              {(['ALL', ...modules] as const).map((m) => {
                const active = filter === m
                const count = m === 'ALL' ? items.length : items.filter((a) => a.module === m).length
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setFilter(m)}
                    className={cn(
                      'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
                      active
                        ? 'border-[#005390] bg-[#005390] text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-[#005390]/40 hover:text-[#005390]',
                    )}
                  >
                    {m === 'ALL' ? 'All' : MODULES[m].label}
                    <span className={cn('ml-1', active ? 'text-white/80' : 'text-gray-400')}>{count}</span>
                  </button>
                )
              })}
            </div>
          )}

          <ul className="divide-y divide-gray-100">
            {shown.map((a, i) => {
              const Icon = TYPE_ICON[a.type] ?? Activity
              const mod = a.module ? MODULES[a.module] : undefined
              const sub = [a.detail, a.actor && `by ${a.actor}`].filter(Boolean).join(' · ')
              const body = (
                <>
                  <span
                    className={cn(
                      'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
                      mod?.tone ?? 'bg-slate-100 text-slate-600',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-[#1f2937]">{a.title}</span>
                      {mod && (
                        <span className="hidden shrink-0 rounded-full bg-gray-100 px-1.5 py-px text-[10px] font-medium text-gray-500 sm:inline">
                          {mod.label}
                        </span>
                      )}
                    </span>
                    {sub && <span className="block truncate text-[11px] text-gray-500">{sub}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[11px] text-gray-400" title={exactTime(a.at)}>
                    {timeAgo(a.at)}
                    {a.href && (
                      <ChevronRight className="h-3.5 w-3.5 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#005390]" />
                    )}
                  </span>
                </>
              )
              return (
                <li key={`${a.type}-${a.at}-${i}`}>
                  {a.href ? (
                    <button
                      type="button"
                      onClick={() => navigate(a.href!)}
                      className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-start gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-slate-50"
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="flex items-start gap-3 py-2.5">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Panel>
  )
}
