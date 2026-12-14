import { useMemo, useState } from 'react'
import { Loader2, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useUpdateEmployeeCareTeam } from '@/hooks/react-query/roster'
import type { EmployeeCarePerson } from '@/lib/services/rosterService'
import { cn, getFileUrl } from '@/lib/utils'

const keyOf = (p: { residentId: string; familyMemberId: string | null }) => `${p.residentId}:${p.familyMemberId ?? ''}`

interface ManageResidentsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  employeeId: string
  employeeName: string
  role: 'NURSE' | 'DOCTOR' | 'CAREGIVER'
  people: EmployeeCarePerson[]
  canUpdate: boolean
}

/**
 * Picks the residents (and residing family members) a nurse or in-house doctor cares for.
 * Saving updates their care team; the staff app shows these people on rostered days when they live
 * in the roster's tower / floor / flat.
 */
export const ManageResidentsDialog = (props: ManageResidentsDialogProps) => (
  <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    {props.open && <ManageResidentsContent {...props} />}
  </Dialog>
)

const ManageResidentsContent = ({
  onOpenChange,
  employeeId,
  employeeName,
  role,
  people,
  canUpdate,
}: ManageResidentsDialogProps) => {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(people.filter((p) => p.assigned).map(keyOf)))
  const [search, setSearch] = useState('')
  const update = useUpdateEmployeeCareTeam(employeeId)

  const flats = useMemo(() => {
    const q = search.trim().toLowerCase()
    const groups = new Map<string, { unitLabel: string; people: EmployeeCarePerson[] }>()
    for (const p of people) {
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.unitLabel.toLowerCase().includes(q) &&
        !p.householdName.toLowerCase().includes(q)
      ) {
        continue
      }
      const key = p.unitId || 'none'
      if (!groups.has(key)) groups.set(key, { unitLabel: p.unitLabel, people: [] })
      groups.get(key)!.people.push(p)
    }
    return [...groups.entries()]
      .map(([unitId, g]) => ({ unitId, ...g }))
      .sort((a, b) => a.unitLabel.localeCompare(b.unitLabel, undefined, { numeric: true }))
  }, [people, search])

  const initial = useMemo(() => new Set(people.filter((p) => p.assigned).map(keyOf)), [people])
  const added = [...selected].filter((k) => !initial.has(k)).length
  const removed = [...initial].filter((k) => !selected.has(k)).length
  const dirty = added > 0 || removed > 0

  const toggle = (keys: string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      keys.forEach((k) => (on ? next.add(k) : next.delete(k)))
      return next
    })

  const save = async () => {
    const subjects = people
      .filter((p) => selected.has(keyOf(p)))
      .map((p) => ({ residentId: p.residentId, familyMemberId: p.familyMemberId }))
    await update.mutateAsync(subjects)
    onOpenChange(false)
  }

  const roleLabel = role === 'NURSE' ? 'nurse' : role === 'CAREGIVER' ? 'caregiver' : 'in-house doctor'

  return (
    <DialogContent className="flex max-h-[88vh] flex-col gap-0 p-0 sm:max-w-2xl">
      <DialogHeader className="border-b px-6 pt-6 pb-4 text-left">
        <DialogTitle className="text-lg">Manage residents</DialogTitle>
        <DialogDescription className="text-sm">
          Residents {employeeName} ({roleLabel}) cares for. They are added to each resident&apos;s care team and show in
          the staff app on rostered days, for those living in the roster&apos;s tower / floor / flat.
        </DialogDescription>
      </DialogHeader>

      <div className="flex items-center gap-3 border-b px-6 py-3">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or flat…"
            className="h-10 rounded-xl pl-9"
          />
        </div>
        <span className="shrink-0 rounded-full bg-[#005390]/10 px-3 py-1 text-xs font-semibold text-[#005390]">
          {selected.size} selected
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        {people.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No one is residing at this property.</p>
        ) : flats.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No residents match “{search}”.</p>
        ) : (
          <div className="space-y-3">
            {flats.map((flat) => {
              const keys = flat.people.map(keyOf)
              const chosen = keys.filter((k) => selected.has(k)).length
              const all = chosen === keys.length
              return (
                <div key={flat.unitId} className="overflow-hidden rounded-xl border border-slate-200">
                  <label className="flex cursor-pointer items-center gap-3 bg-slate-50 px-4 py-2.5">
                    <Checkbox
                      checked={all}
                      onCheckedChange={(v) => toggle(keys, v === true)}
                      disabled={!canUpdate}
                      aria-label={`Select everyone in ${flat.unitLabel}`}
                    />
                    <span className="text-sm font-semibold text-slate-900">{flat.unitLabel}</span>
                    <span className="text-xs text-slate-500">
                      {chosen}/{keys.length} selected
                    </span>
                  </label>
                  <ul className="divide-y divide-slate-100">
                    {flat.people.map((p) => {
                      const k = keyOf(p)
                      const isMember = !!p.familyMemberId
                      return (
                        <li key={k}>
                          <label
                            className={cn(
                              'flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-slate-50',
                              isMember && 'pl-10',
                            )}
                          >
                            <Checkbox
                              checked={selected.has(k)}
                              onCheckedChange={(v) => toggle([k], v === true)}
                              disabled={!canUpdate}
                            />
                            <span
                              className={cn(
                                'flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold',
                                isMember ? 'bg-violet-100 text-violet-700' : 'bg-[#005390]/10 text-[#005390]',
                              )}
                            >
                              {p.photoUrl ? (
                                <img src={getFileUrl(p.photoUrl)} alt="" className="h-full w-full object-cover" />
                              ) : (
                                p.name[0]?.toUpperCase()
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                                {p.name}
                                <span
                                  className={cn(
                                    'rounded-full border px-2 py-px text-[10px] font-semibold capitalize',
                                    isMember
                                      ? 'border-violet-200 bg-violet-50 text-violet-700'
                                      : 'border-blue-200 bg-blue-50 text-blue-700',
                                  )}
                                >
                                  {p.label}
                                </span>
                              </span>
                              {isMember && (
                                <span className="block text-xs text-slate-500">Family of {p.householdName}</span>
                              )}
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <DialogFooter className="mx-0 mb-0 items-center border-t px-6 py-4 sm:justify-between">
        <p className="text-xs text-slate-500">{dirty ? `${added} to add · ${removed} to remove` : 'No changes yet'}</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={update.isPending}>
            Cancel
          </Button>
          {canUpdate && (
            <Button
              type="button"
              onClick={() => void save()}
              disabled={!dirty || update.isPending}
              className="bg-[#005390] text-white hover:bg-[#003d6b]"
            >
              {update.isPending && <Loader2 className="size-4 animate-spin" />}
              Save
            </Button>
          )}
        </div>
      </DialogFooter>
    </DialogContent>
  )
}

export default ManageResidentsDialog
