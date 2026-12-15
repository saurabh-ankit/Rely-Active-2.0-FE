import React, { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Heart, Loader2, Plus, Search, Trash2, UserPlus, X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  useAssignCareTeamMutation,
  useCareTeamCandidatesQuery,
  useCareTeamQuery,
  useRemoveCareTeamMemberMutation,
} from '@/hooks/react-query/resident'
import type { CareTeamCandidate, CareTeamMember } from '@/lib/services/residentService'
import { cn } from '@/lib/utils'
import { CareAvatar } from './CareTeamAvatars'
import { CARE_ROLES, CARE_ROLE_STYLE, type CareRole } from './careRoles'

export interface AssignCareTeamDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Clinical subject id: the resident, or `residentId:familyMemberId` for a family member. */
  residentId: string
  residentName?: string
  /** Kept for callers; the server uses the resident's own property. */
  propertyId?: string | null
  /** Show Add and Remove (needs update access to the Medical tab or the roster). */
  canEdit?: boolean
  /** Called after someone is added or removed. */
  onSuccess?: () => void
}

function getMemberDisplayName(member: CareTeamMember): string {
  const fn = member.user?.profile?.firstName || ''
  const ln = member.user?.profile?.lastName || ''
  return `${fn} ${ln}`.trim() || member.user?.username || 'Unknown'
}

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
  (err instanceof Error ? err.message : fallback)

type RoleFilter = CareRole | 'ALL'

/**
 * A person's care team, grouped by role. With edit access, nurses, caregivers and in-house doctors
 * of the property can be added and removed here; Shift & Roster → employee → "Manage residents"
 * edits the same rows.
 */
const CareTeamContent: React.FC<{
  onClose: () => void
  residentId: string
  residentName?: string
  canEdit: boolean
  onChanged?: () => void
}> = ({ onClose, residentId, residentName, canEdit, onChanged }) => {
  const { data: currentTeam = [], isLoading } = useCareTeamQuery(residentId)
  const activeTeam = useMemo(() => currentTeam.filter((m) => m.isActive), [currentTeam])
  const { data: candidates = [], isLoading: candidatesLoading } = useCareTeamCandidatesQuery(residentId, canEdit)
  const assign = useAssignCareTeamMutation(residentId)
  const remove = useRemoveCareTeamMemberMutation(residentId)
  const [addingId, setAddingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL')
  const [search, setSearch] = useState('')
  const addPanelRef = useRef<HTMLDivElement>(null)

  const onTeam = useMemo(() => new Set(activeTeam.map((m) => m.userId)), [activeTeam])
  const available = useMemo(() => candidates.filter((c) => !onTeam.has(c.userId)), [candidates, onTeam])
  const shownCandidates = useMemo(() => {
    const q = search.trim().toLowerCase()
    return available.filter(
      (c) =>
        (roleFilter === 'ALL' || c.role === roleFilter) &&
        (!q || c.name.toLowerCase().includes(q) || (c.employeeCode || '').toLowerCase().includes(q)),
    )
  }, [available, roleFilter, search])

  const handleAdd = (c: CareTeamCandidate) => {
    setAddingId(c.userId)
    assign.mutate(
      { userId: c.userId, role: c.role },
      {
        onSuccess: () => {
          toast.success(`${c.name} added to the care team`)
          onChanged?.()
        },
        onError: (err) => toast.error(errorMessage(err, 'Could not add to the care team')),
        onSettled: () => setAddingId(null),
      },
    )
  }

  const handleRemove = (member: CareTeamMember) => {
    setRemovingId(member.id)
    remove.mutate(member.id, {
      onSuccess: () => {
        toast.success(`${getMemberDisplayName(member)} removed from the care team`)
        onChanged?.()
      },
      onError: (err) => toast.error(errorMessage(err, 'Could not remove from the care team')),
      onSettled: () => setRemovingId(null),
    })
  }

  /** From an empty role section: show that role's staff in the add panel. */
  const startAdding = (role: CareRole) => {
    setRoleFilter(role)
    setSearch('')
    addPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  return (
    <div className="relative my-auto flex max-h-[90vh] w-full flex-col overflow-hidden rounded-3xl border border-white/40 bg-white shadow-2xl animate-in zoom-in-95 duration-200 dark:border-gray-800 dark:bg-slate-900">
      {/* Header */}
      <div className="shrink-0 border-b border-gray-100 bg-gradient-to-br from-rose-50/80 via-white to-white px-6 pt-5 pb-4 dark:border-gray-800 dark:from-rose-950/20 dark:via-slate-900 dark:to-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 p-2.5 text-white shadow-md shadow-rose-500/20">
              <Heart className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-gray-900 dark:text-white">Care Team</h2>
              {residentName && (
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Doctors, nurses and caregivers caring for{' '}
                  <span className="font-bold text-[#005390] dark:text-sky-300">{residentName}</span>
                </p>
              )}
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            className="cursor-pointer rounded-xl text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-gray-300"
          >
            <X className="h-5 w-5" />
            <span className="sr-only">Close</span>
          </Button>
        </div>
        {!isLoading && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {CARE_ROLES.map((role) => {
              const n = activeTeam.filter((m) => m.role === role).length
              const style = CARE_ROLE_STYLE[role]
              return (
                <span
                  key={role}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                    n > 0
                      ? style.chip
                      : 'border-gray-200 bg-white text-gray-400 dark:border-gray-700 dark:bg-transparent',
                  )}
                >
                  <style.Icon className="h-3 w-3" />
                  {n} {n === 1 ? style.label : style.title}
                </span>
              )
            })}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
        {isLoading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : (
          CARE_ROLES.map((role) => {
            const members = activeTeam.filter((m) => m.role === role)
            const style = CARE_ROLE_STYLE[role]
            return (
              <section key={role} className="space-y-2">
                <h3
                  className={cn('flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase', style.text)}
                >
                  <style.Icon className="h-3.5 w-3.5" />
                  {style.title}
                  <span className="font-semibold text-gray-400">({members.length})</span>
                </h3>
                {members.length === 0 ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-gray-200 px-3.5 py-3 dark:border-gray-700">
                    <p className="text-xs text-gray-400">No {style.label.toLowerCase()} assigned</p>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => startAdding(role)}
                        className={cn(
                          'inline-flex cursor-pointer items-center gap-1 text-xs font-semibold hover:underline',
                          style.text,
                        )}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add {style.label.toLowerCase()}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className={cn('grid grid-cols-1 gap-2', members.length > 1 && 'sm:grid-cols-2')}>
                    {members.map((member) => {
                      const name = getMemberDisplayName(member)
                      const code = member.user?.profile?.employeeCode
                      return (
                        <div
                          key={member.id}
                          className="group relative flex items-center gap-3 overflow-hidden rounded-xl border border-gray-100 bg-white py-2.5 pr-2 pl-4 shadow-2xs transition-shadow hover:shadow-sm dark:border-gray-800 dark:bg-slate-900"
                        >
                          <span className={cn('absolute inset-y-0 left-0 w-1', style.accent)} />
                          <CareAvatar
                            name={name}
                            photoUrl={member.user?.profile?.photoUrl}
                            role={role}
                            className="h-9 w-9 text-xs"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-gray-900 dark:text-white">{name}</p>
                            <p className="truncate text-[11px] text-gray-500">
                              <span className={cn('font-semibold', style.text)}>{style.label}</span>
                              {code ? ` · ${code}` : ''}
                            </p>
                          </div>
                          {canEdit && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleRemove(member)}
                              disabled={removingId === member.id}
                              className="shrink-0 rounded-lg text-gray-300 hover:bg-red-50 hover:text-red-600 dark:text-gray-600 dark:hover:bg-red-950/40"
                              title={`Remove ${name}`}
                            >
                              {removingId === member.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                              <span className="sr-only">Remove {name}</span>
                            </Button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            )
          })
        )}

        {/* Add panel */}
        {canEdit && !isLoading && (
          <div
            ref={addPanelRef}
            className="space-y-3 rounded-2xl border border-gray-100 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-slate-800/40"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-sm font-bold text-gray-800 dark:text-gray-100">
                <UserPlus className="h-4 w-4 text-[#005390] dark:text-sky-300" />
                Add to care team
              </p>
              <div className="flex flex-wrap gap-1">
                {(['ALL', ...CARE_ROLES] as const).map((r) => {
                  const n = r === 'ALL' ? available.length : available.filter((c) => c.role === r).length
                  const active = roleFilter === r
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoleFilter(r)}
                      className={cn(
                        'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
                        active
                          ? 'border-[#005390] bg-[#005390] text-white'
                          : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:bg-slate-900 dark:text-gray-300',
                      )}
                    >
                      {r === 'ALL' ? 'All' : CARE_ROLE_STYLE[r].title} ({n})
                    </button>
                  )
                })}
              </div>
            </div>

            {candidatesLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              </div>
            ) : available.length === 0 ? (
              <p className="py-2 text-xs text-gray-500 dark:text-gray-400">
                {candidates.length === 0
                  ? 'No nurses, caregivers or in-house doctors at this property yet.'
                  : 'Everyone available is already on the care team.'}
              </p>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name or employee code"
                    aria-label="Search staff"
                    className="h-9 w-full rounded-xl border border-gray-200 bg-white pr-3 pl-9 text-sm outline-none placeholder:text-gray-400 focus:border-[#005390] focus:ring-2 focus:ring-[#005390]/15 dark:border-gray-700 dark:bg-slate-900"
                  />
                </div>
                <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
                  {shownCandidates.length === 0 ? (
                    <li className="py-3 text-center text-xs text-gray-400">No matching staff</li>
                  ) : (
                    shownCandidates.map((c) => {
                      const style = CARE_ROLE_STYLE[c.role]
                      return (
                        <li
                          key={c.userId}
                          className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 shadow-2xs dark:bg-slate-900"
                        >
                          <CareAvatar
                            name={c.name}
                            photoUrl={c.photoUrl}
                            role={c.role}
                            className="h-8 w-8 text-[11px]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{c.name}</p>
                            {c.employeeCode && (
                              <p className="truncate font-mono text-[10px] text-gray-400">{c.employeeCode}</p>
                            )}
                          </div>
                          <span
                            className={cn(
                              'hidden shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold sm:inline',
                              style.chip,
                            )}
                          >
                            {style.label}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleAdd(c)}
                            disabled={addingId !== null}
                            className="h-7 shrink-0 rounded-lg border-[#005390]/30 px-2.5 text-xs font-semibold text-[#005390] hover:bg-[#005390]/5 dark:text-sky-300"
                          >
                            {addingId === c.userId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" />
                                Add
                              </>
                            )}
                          </Button>
                        </li>
                      )
                    })
                  )}
                </ul>
              </>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-100 px-6 py-3.5 dark:border-gray-800">
        <p className="text-[11px] text-gray-400">Also editable in Shift &amp; Roster → employee → Manage residents.</p>
        <Button type="button" size="sm" onClick={onClose} className="shrink-0 rounded-xl px-5">
          Done
        </Button>
      </div>
    </div>
  )
}

export const AssignCareTeamDialog: React.FC<AssignCareTeamDialogProps> = ({
  open,
  onOpenChange,
  residentId,
  residentName,
  canEdit = false,
  onSuccess,
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    {open && (
      <DialogContent
        className="max-h-[90vh] max-w-xl border-none bg-transparent p-0 shadow-none sm:max-w-xl"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">Care Team</DialogTitle>
        <DialogDescription className="sr-only">Doctors, nurses and caregivers caring for this person</DialogDescription>
        <CareTeamContent
          key={residentId}
          onClose={() => onOpenChange(false)}
          residentId={residentId}
          residentName={residentName}
          canEdit={canEdit}
          onChanged={onSuccess}
        />
      </DialogContent>
    )}
  </Dialog>
)

export default AssignCareTeamDialog
