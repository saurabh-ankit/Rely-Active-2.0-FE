import { Check, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useHandOffTaskMutation, useTaskHandoffCandidatesQuery } from '@/hooks/react-query/taskChecklist'
import type { TaskOccurrence } from '@/lib/types/taskChecklist'
import { cn } from '@/lib/utils'
import { personName } from '../constants'

function HandoffForm({ occurrence, onClose }: { occurrence: TaskOccurrence; onClose: () => void }) {
  const { data: candidates = [], isLoading, isError } = useTaskHandoffCandidatesQuery(occurrence.id, true)
  const handOff = useHandOffTaskMutation()
  const [userIds, setUserIds] = useState<string[]>([])
  const toggle = (id: string) =>
    setUserIds((picked) => (picked.includes(id) ? picked.filter((v) => v !== id) : [...picked, id]))
  const [note, setNote] = useState('')

  return (
    <>
      <div className="max-h-72 space-y-1.5 overflow-y-auto" role="group" aria-label="Employees">
        {isLoading && <Skeleton className="h-12 w-full rounded-xl" />}
        {isError && (
          <p className="py-4 text-center text-sm text-rose-600">The department's people could not be loaded.</p>
        )}
        {!isLoading && !isError && candidates.length === 0 && (
          <p className="py-6 text-center text-sm text-slate-500">Everyone in this department already has this task.</p>
        )}
        {candidates.map((person) => {
          const selected = userIds.includes(person.id)
          return (
            <button
              key={person.id}
              type="button"
              role="checkbox"
              aria-checked={selected}
              onClick={() => toggle(person.id)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition',
                selected
                  ? 'border-[#7C3AED] bg-violet-50 ring-2 ring-[#7C3AED]/15'
                  : 'border-slate-200 bg-white hover:bg-slate-50',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-4 shrink-0 place-items-center rounded border',
                  selected ? 'border-[#7C3AED] bg-[#7C3AED] text-white' : 'border-slate-300 bg-white',
                )}
              >
                {selected && <Check className="size-3" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-800">{personName(person)}</span>
                {person.email && <span className="block truncate text-[11px] text-slate-500">{person.email}</span>}
              </span>
              <span className="flex shrink-0 flex-wrap justify-end gap-1">
                {person.roles.map((role) => (
                  <span
                    key={role}
                    className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                  >
                    {role}
                  </span>
                ))}
              </span>
            </button>
          )
        })}
      </div>
      <Textarea
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        placeholder="Add a note for them (optional)"
        aria-label="Note"
      />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={userIds.length === 0 || handOff.isPending}
          onClick={() =>
            handOff.mutate(
              { id: occurrence.id, userIds, ...(note.trim() ? { note: note.trim() } : {}) },
              { onSuccess: onClose },
            )
          }
        >
          {handOff.isPending && <Loader2 className="size-4 animate-spin" />}
          {userIds.length > 1 ? `Hand off to ${userIds.length}` : 'Hand off'}
        </Button>
      </DialogFooter>
    </>
  )
}

/** Gives a task to other people of its department. The assignee stays accountable and can take it back. */
export function HandoffDialog({
  occurrence,
  open,
  onClose,
}: {
  occurrence: TaskOccurrence
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Hand off “{occurrence.checklist?.title}”</DialogTitle>
          <DialogDescription>
            Pick one or more people from {occurrence.department?.name ?? 'the department'} to do this task. They are
            notified, and it stays on your dashboard until it is done.
          </DialogDescription>
        </DialogHeader>
        {open && <HandoffForm occurrence={occurrence} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
