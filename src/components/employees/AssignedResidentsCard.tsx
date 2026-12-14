import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { EmployeeCarePerson } from '@/lib/services/rosterService'
import { getFileUrl } from '@/lib/utils'

interface AssignedResidentsCardProps {
  /** People on the employee's care team (only the assigned ones are shown). */
  people: EmployeeCarePerson[]
  /** Shows an Edit button (opens "Manage residents"). */
  onEdit?: () => void
  /** Text under the title. */
  description?: string
  loading?: boolean
}

/** Residents on a nurse's, caregiver's or in-house doctor's care team at this property. */
export function AssignedResidentsCard({
  people,
  onEdit,
  description = 'Shown in the staff app on rostered days, for those living in the roster’s tower / floor / flat.',
  loading = false,
}: AssignedResidentsCardProps) {
  const assigned = people.filter((p) => p.assigned)
  return (
    <Card className="gap-0 rounded-2xl border-slate-200/80 bg-white px-4 py-4 shadow-none sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">Assigned residents ({assigned.length})</p>
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        </div>
        {onEdit && (
          <Button
            type="button"
            variant="ghost"
            onClick={onEdit}
            className="h-8 shrink-0 rounded-lg px-3 text-xs font-semibold text-[#005390] hover:bg-[#005390]/10 hover:text-[#005390]"
          >
            Edit
          </Button>
        )}
      </div>
      {loading ? (
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">Loading…</p>
      ) : assigned.length === 0 ? (
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">
          No residents assigned yet. Add them from Shift &amp; Roster → employee → Manage residents.
        </p>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {assigned.map((person) => (
            <div
              key={`${person.residentId}:${person.familyMemberId ?? ''}`}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#005390]/10 text-sm font-bold text-[#005390]">
                {person.photoUrl ? (
                  <img src={getFileUrl(person.photoUrl)} alt={person.name} className="h-full w-full object-cover" />
                ) : (
                  (person.name || '?').charAt(0).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{person.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {[person.label, person.unitLabel].filter(Boolean).join(' · ')}
                </p>
                {person.familyMemberId && person.householdName && (
                  <p className="truncate text-[11px] text-slate-400">Household of {person.householdName}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
