import { Loader2 } from 'lucide-react'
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
  const [userId, setUserId] = useState<string | null>(null)
  const [note, setNote] = useState('')

  return (
    <>
      <div className="max-h-72 space-y-1.5 overflow-y-auto" role="radiogroup" aria-label="Employee">
        {isLoading && <Skeleton className="h-12 w-full rounded-xl" />}
        {isError && (
          <p className="py-4 text-center text-sm text-rose-600">The department's people could not be loaded.</p>
        )}
        {!isLoading && !isError && candidates.length === 0 && (
          <p className="py-6 text-center text-sm text-slate-500">
            There is nobody else in this department to hand the task to.
          </p>
        )}
        {candidates.map((person) => {
          const selected = userId === person.id
          return (
            <button
              key={person.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setUserId(person.id)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition',
                selected
                  ? 'border-[#7C3AED] bg-violet-50 ring-2 ring-[#7C3AED]/15'
                  : 'border-slate-200 bg-white hover:bg-slate-50',
              )}
            >
              <span className="min-w-0">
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
          disabled={!userId || handOff.isPending}
          onClick={() =>
            handOff.mutate(
              { id: occurrence.id, userId, ...(note.trim() ? { note: note.trim() } : {}) },
              { onSuccess: onClose },
            )
          }
        >
          {handOff.isPending && <Loader2 className="size-4 animate-spin" />}
          Hand off
        </Button>
      </DialogFooter>
    </>
  )
}

/** Gives a task to another person of its department. The assignee stays accountable and can take it back. */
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
            Pick someone from {occurrence.department?.name ?? 'the department'} to do this task. They are notified, and
            it stays on your dashboard until it is done.
          </DialogDescription>
        </DialogHeader>
        {open && <HandoffForm occurrence={occurrence} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
