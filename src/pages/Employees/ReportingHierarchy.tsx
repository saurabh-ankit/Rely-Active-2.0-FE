import { useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronDown, ChevronRight, Minimize2, Maximize2, Network, Search, UserX } from 'lucide-react'
import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import { useLocationStore } from '@/lib/stores/locationStore'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import './ReportingHierarchy.css'

/** One role a person holds at the property. */
interface TreeRole {
  roleCode: string
  roleName: string
  designation: string | null
  department: string | null
}

/**
 * A person at the property and who they report to there. Reports To is per role (department), so a
 * person reporting to two admins comes as two entries, each with the roles that report there.
 */
interface TreePerson {
  /** The entry: unique in the list. */
  id: string
  userId: string
  /** People report to this entry: it holds the person's Admin or Super Admin role. */
  isManagerEntry: boolean
  name: string
  employeeCode: string | null
  photoUrl: string | null
  isActive: boolean
  isSuperAdmin: boolean
  reportingToId: string | null
  roles: TreeRole[]
}

interface ReportingTree {
  property: { id: string; name: string }
  people: TreePerson[]
}

const ROLE_TONE: Record<string, string> = {
  SUPER_ADMIN: 'border-rose-200 bg-rose-50 text-rose-700',
  ADMIN: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  EMPLOYEE: 'border-sky-200 bg-sky-50 text-sky-700',
  DOCTOR: 'border-teal-200 bg-teal-50 text-teal-700',
  NURSE: 'border-pink-200 bg-pink-50 text-pink-700',
  CAREGIVER: 'border-violet-200 bg-violet-50 text-violet-700',
}
const ACCENT: Record<string, string> = {
  SUPER_ADMIN: 'border-t-rose-400',
  ADMIN: 'border-t-indigo-400',
}
/** Order among colleagues: Super Admins, then Admins, then everyone else; then by name. */
const RANK: Record<string, number> = { SUPER_ADMIN: 0, ADMIN: 1 }
const rankOf = (p: TreePerson) => Math.min(...p.roles.map((r) => RANK[r.roleCode] ?? 2), 2)
const byRankThenName = (a: TreePerson, b: TreePerson) => rankOf(a) - rankOf(b) || a.name.localeCompare(b.name)

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase()

const matches = (p: TreePerson, term: string) =>
  !!term &&
  [p.name, p.employeeCode, ...p.roles.flatMap((r) => [r.roleName, r.designation, r.department])]
    .filter(Boolean)
    .some((v) => String(v).toLowerCase().includes(term))

interface CardProps {
  person: TreePerson
  reports: number
  /** All the people under them (direct and indirect). */
  team: number
  collapsed: boolean
  onToggle?: (() => void) | undefined
  /** Searching: true = a match, false = not one, undefined = no search. */
  highlight: boolean | undefined
  onOpen: () => void
}

/** A person in the chart: who they are, their roles here, and how many report to them. */
function PersonCard({ person, reports, team, collapsed, onToggle, highlight, onOpen }: CardProps) {
  const top = person.roles.map((r) => r.roleCode).find((c) => ACCENT[c])
  return (
    <div
      className={cn(
        'relative w-60 rounded-xl border border-gray-200 border-t-4 bg-white p-3 text-left shadow-2xs transition dark:border-gray-700 dark:bg-slate-900',
        top ? ACCENT[top] : 'border-t-sky-300',
        highlight === true && 'ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-slate-950',
        highlight === false && 'opacity-40',
        !person.isActive && 'bg-gray-50 dark:bg-slate-800',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-2.5 text-left focus:outline-none"
        title="Open employee details"
      >
        {person.photoUrl ? (
          <img src={person.photoUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#005390]/10 text-xs font-bold text-[#005390]">
            {initialsOf(person.name)}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-gray-900 hover:text-[#005390] dark:text-white">
            {person.name}
          </span>
          <span className="block truncate font-mono text-[10px] text-gray-400">
            {person.employeeCode || '—'}
            {!person.isActive && <span className="ml-1.5 font-sans font-semibold text-gray-500">· Inactive</span>}
          </span>
        </span>
      </button>

      <div className="mt-2 space-y-1">
        {person.roles.map((r, i) => (
          <div
            key={`${r.roleCode}-${r.designation}-${r.department}-${i}`}
            className="flex flex-wrap items-center gap-1"
          >
            <span
              className={cn(
                'rounded-full border px-2 py-px text-[10px] font-semibold',
                ROLE_TONE[r.roleCode] || 'border-slate-200 bg-slate-100 text-slate-700',
              )}
            >
              {r.roleName}
            </span>
            {r.designation && (
              <span className="text-[11px] font-medium text-gray-700 dark:text-gray-200">{r.designation}</span>
            )}
            {r.department && <span className="truncate text-[10px] text-gray-400">· {r.department}</span>}
          </div>
        ))}
      </div>

      {reports > 0 && (
        <button
          type="button"
          onClick={onToggle}
          className="mt-2.5 flex w-full items-center justify-between rounded-lg bg-gray-50 px-2 py-1 text-[11px] font-semibold text-gray-600 hover:bg-gray-100 dark:bg-slate-800 dark:text-gray-300 dark:hover:bg-slate-700"
        >
          <span>
            {reports} direct {reports === 1 ? 'report' : 'reports'}
            {team > reports && <span className="font-normal text-gray-400"> · {team} in team</span>}
          </span>
          {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  )
}

/**
 * Reporting hierarchy of the selected property: who reports to whom there. Reports to is set per
 * property, so the same person can sit under different admins at different properties.
 */
export default function ReportingHierarchyPage() {
  const navigate = useNavigate()
  const locationId = useLocationStore((s) => s.selectedLocationId)
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const { data, isLoading, isError } = useQuery({
    queryKey: ['reporting-tree', locationId],
    queryFn: async () => {
      const res = await api.get(API_ENDPOINTS.property.reportingTree(locationId!))
      return res.data?.data as ReportingTree
    },
    enabled: !!locationId,
  })

  const tree = useMemo(() => {
    const people = data?.people ?? []
    const childrenOf = new Map<string, TreePerson[]>()
    for (const p of people) {
      if (!p.reportingToId) continue
      const list = childrenOf.get(p.reportingToId) ?? []
      list.push(p)
      childrenOf.set(p.reportingToId, list)
    }
    for (const list of childrenOf.values()) list.sort(byRankThenName)
    /** Who reports to this entry (only the person's Admin entry has reports). */
    const kidsOf = (p: TreePerson) => (p.isManagerEntry ? (childrenOf.get(p.userId) ?? []) : [])
    // Team size by person: everyone under them (direct or indirect), each person once.
    const teamSize = new Map<string, number>()
    const teamOf = (userId: string, seen: Set<string>): void => {
      for (const c of childrenOf.get(userId) ?? []) {
        if (seen.has(c.userId)) continue
        seen.add(c.userId)
        if (c.isManagerEntry) teamOf(c.userId, seen)
      }
    }
    for (const id of childrenOf.keys()) {
      const seen = new Set<string>([id])
      teamOf(id, seen)
      teamSize.set(id, seen.size - 1)
    }
    const top = people.filter((p) => !p.reportingToId)
    const userCount = (list: TreePerson[]) => new Set(list.map((p) => p.userId)).size
    const notReporting = top.filter((p) => kidsOf(p).length === 0).sort(byRankThenName)
    return {
      people,
      kidsOf,
      teamSize,
      roots: top.filter((p) => kidsOf(p).length > 0).sort(byRankThenName),
      notReporting,
      peopleCount: userCount(people),
      reporting: userCount(people.filter((p) => p.reportingToId)),
      notReportingCount: userCount(notReporting),
    }
  }, [data])

  const term = search.trim().toLowerCase()
  const matchCount = term ? new Set(tree.people.filter((p) => matches(p, term)).map((p) => p.userId)).size : 0
  const managers = [...tree.teamSize.keys()]

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const renderPerson = (p: TreePerson, path: Set<string>): ReactNode => {
    const kids = path.has(p.userId) ? [] : tree.kidsOf(p)
    // While searching every branch is open, so matches deep down show.
    const isCollapsed = !term && collapsed.has(p.userId)
    const nextPath = new Set(path).add(p.userId)
    const allLeaves = kids.every((k) => tree.kidsOf(k).length === 0)
    return (
      <li key={p.id}>
        <PersonCard
          person={p}
          reports={kids.length}
          team={tree.teamSize.get(p.userId) ?? 0}
          collapsed={isCollapsed}
          onToggle={() => toggle(p.userId)}
          highlight={term ? matches(p, term) : undefined}
          onOpen={() => navigate(`/admin/employees/details/${p.userId}`)}
        />
        {kids.length > 0 && !isCollapsed && (
          <ul className={cn(allLeaves && kids.length > 2 && 'org-stack')}>
            {kids.map((k) => renderPerson(k, nextPath))}
          </ul>
        )}
      </li>
    )
  }

  return (
    <div className="space-y-6 pb-12">
      <button
        type="button"
        onClick={() => navigate('/admin/employees')}
        className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-[#005390] dark:text-gray-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Employees
      </button>

      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-2xs sm:flex-row sm:items-center dark:border-gray-800 dark:bg-slate-900">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white">
            <Network className="h-5 w-5 text-[#005390]" />
            Reporting Hierarchy{data?.property?.name ? ` · ${data.property.name}` : ''}
          </h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Who reports to whom at this property. Reports To is set per department, so someone working in two
            departments can appear under two admins.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-lg bg-gray-50 px-3 py-1.5 font-semibold text-gray-700 dark:bg-slate-800 dark:text-gray-200">
            {tree.peopleCount} people
          </span>
          <span className="rounded-lg bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700">
            {tree.reporting} reporting
          </span>
          <span className="rounded-lg bg-amber-50 px-3 py-1.5 font-semibold text-amber-700">
            {tree.notReportingCount} not reporting
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-slate-900">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a person, role, designation or department…"
            className="h-9 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 dark:border-gray-700 dark:bg-slate-900 dark:text-gray-200"
          />
        </div>
        <div className="flex items-center gap-2">
          {term && (
            <span className="text-xs font-medium text-gray-500">
              {matchCount} {matchCount === 1 ? 'match' : 'matches'}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            icon={<Maximize2 className="h-3.5 w-3.5" />}
            onClick={() => setCollapsed(new Set())}
            disabled={collapsed.size === 0}
          >
            Expand all
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<Minimize2 className="h-3.5 w-3.5" />}
            onClick={() => setCollapsed(new Set(managers.filter((id) => tree.roots.every((r) => r.userId !== id))))}
            disabled={managers.length === 0}
          >
            Collapse teams
          </Button>
        </div>
      </div>

      {!locationId ? (
        <p className="rounded-2xl border border-dashed border-gray-200 p-10 text-center text-sm text-gray-500">
          Choose a property at the top to see its reporting hierarchy.
        </p>
      ) : isLoading ? (
        <p className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-slate-900">
          Loading the reporting hierarchy…
        </p>
      ) : isError ? (
        <p className="rounded-2xl border border-red-100 bg-red-50 p-10 text-center text-sm text-red-600">
          Could not load the reporting hierarchy.
        </p>
      ) : (
        <>
          <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-2xs dark:border-gray-800 dark:bg-slate-900">
            <h3 className="mb-4 text-sm font-bold text-gray-900 dark:text-white">Reporting lines</h3>
            {tree.roots.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">
                No one at this property reports to anyone yet. Set Reports To on an employee&apos;s profile.
              </p>
            ) : (
              <div className="org-tree overflow-x-auto pb-4">
                <ul className="mx-auto w-max">{tree.roots.map((r) => renderPerson(r, new Set()))}</ul>
              </div>
            )}
          </section>

          {tree.notReporting.length > 0 && (
            <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-2xs dark:border-gray-800 dark:bg-slate-900">
              <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
                <UserX className="h-4 w-4 text-amber-600" />
                Not reporting ({tree.notReporting.length})
              </h3>
              <p className="mb-4 mt-0.5 text-xs text-gray-500">
                Roles that report to no one here (and no one reports to them).
              </p>
              <div className="flex flex-wrap items-start gap-3">
                {tree.notReporting.map((p) => (
                  <PersonCard
                    key={p.id}
                    person={p}
                    reports={0}
                    team={0}
                    collapsed={false}
                    highlight={term ? matches(p, term) : undefined}
                    onOpen={() => navigate(`/admin/employees/details/${p.userId}`)}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
