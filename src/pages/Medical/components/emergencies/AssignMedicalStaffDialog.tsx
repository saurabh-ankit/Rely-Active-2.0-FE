import { useState } from 'react'
import { Loader2, MapPin, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAssignMedicalTicket, useMedicalAssignees } from '@/hooks/react-query/medicalTickets'
import { MedicalApiError, type MedicalAssignee, type MedicalTicket } from '@/lib/services/medicalTicketService'
import { cn } from '@/lib/utils'
import { notifyError, notifySuccess } from '@/utils/toast'

/**
 * Pick the doctor or nurse for an emergency: on shift now first, then those whose shift covers the
 * resident's flat, then the least busy. Off-shift staff can be picked after confirming.
 */
export function AssignMedicalStaffDialog({
  locationId,
  ticket,
  open,
  onClose,
}: {
  locationId: string
  ticket: MedicalTicket
  open: boolean
  onClose: () => void
}) {
  const { data, isLoading, isError, error, refetch } = useMedicalAssignees(locationId, ticket.id, open)
  const assign = useAssignMedicalTicket(locationId)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [instruction, setInstruction] = useState('')
  const [confirmOffShift, setConfirmOffShift] = useState<MedicalAssignee | null>(null)

  const assignees = data?.assignees ?? []
  const selected = assignees.find((a) => a.userId === selectedId) ?? null

  const handleClose = () => {
    setInstruction('')
    setConfirmOffShift(null)
    onClose()
  }

  const submit = async (confirm = false) => {
    if (!selected) return
    try {
      const trimmedInstruction = instruction.trim()
      const res = await assign.mutateAsync({
        id: ticket.id,
        assigneeUserId: selected.userId,
        confirmOffShift: confirm,
        instruction: trimmedInstruction || null,
      })
      notifySuccess(res.message)
      handleClose()
    } catch (err) {
      if (err instanceof MedicalApiError && err.code === 'OFF_SHIFT') {
        setConfirmOffShift(selected)
        return
      }
      notifyError('Could not assign', err instanceof Error ? err.message : undefined)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{ticket.assignee ? 'Reassign' : 'Assign'} doctor or nurse</DialogTitle>
          <DialogDescription>
            {ticket.emergencyLabel} · {ticket.person.name}
            {ticket.flatLabel ? ` · ${ticket.flatLabel}` : ''}
          </DialogDescription>
        </DialogHeader>

        {confirmOffShift ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">{confirmOffShift.name} is not on shift right now.</p>
            <p className="mt-1 text-xs">They will still get the alert. Assign anyway?</p>
          </div>
        ) : isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="size-6 animate-spin text-[#005390]" />
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error instanceof Error ? error.message : 'Could not load the doctors and nurses.'}{' '}
            <button type="button" className="font-semibold underline" onClick={() => refetch()}>
              Try again
            </button>
          </div>
        ) : assignees.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-gray-500">
            No doctors or nurses are set up at this property. Add staff with the Doctor or Nurse role first.
          </p>
        ) : (
          <>
            <p className="text-xs text-gray-500">
              {data?.onShiftCount ?? 0} on shift now · {assignees.length} in total
            </p>
            <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1" role="radiogroup" aria-label="Doctor or nurse">
              {assignees.map((a) => {
                const isCurrent = ticket.assignee?.id === a.userId
                return (
                  <button
                    key={a.userId}
                    type="button"
                    role="radio"
                    aria-checked={selectedId === a.userId}
                    disabled={isCurrent}
                    onClick={() => setSelectedId(a.userId)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition',
                      selectedId === a.userId
                        ? 'border-[#005390] bg-sky-50 ring-1 ring-[#005390]'
                        : 'hover:border-gray-300',
                      !a.onShift && 'opacity-70',
                      isCurrent && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    {a.photoUrl ? (
                      <img src={a.photoUrl} alt="" className="size-9 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500">
                        <UserRound className="size-4" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-gray-900">{a.name}</span>
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-600">
                          {a.roleLabel}
                        </span>
                        {isCurrent && <span className="text-[10px] font-semibold text-gray-500">(current)</span>}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-gray-500">
                        <span
                          className={a.onShift ? 'font-semibold text-emerald-700' : a.offToday ? 'text-rose-600' : ''}
                        >
                          {a.onShift
                            ? 'On shift now'
                            : a.offToday
                              ? 'Off today'
                              : a.scheduledToday
                                ? 'Later today'
                                : 'Not on shift'}
                        </span>
                        {a.shiftLabel && <span>{a.shiftLabel}</span>}
                        {a.coversFlat && (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-[#005390]">
                            <MapPin className="size-3" /> Covers this flat
                          </span>
                        )}
                        {a.activeTickets > 0 && (
                          <span className="text-amber-700">
                            {a.activeTickets} active emergenc{a.activeTickets === 1 ? 'y' : 'ies'}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="space-y-1.5 pt-1">
              <label htmlFor="medical-assign-instruction" className="text-xs font-semibold text-gray-600">
                Instructions (optional)
              </label>
              <Textarea
                id="medical-assign-instruction"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Optional instructions for the doctor or nurse and resident"
              />
            </div>
          </>
        )}

        <DialogFooter>
          {confirmOffShift ? (
            <>
              <Button variant="outline" onClick={() => setConfirmOffShift(null)} disabled={assign.isPending}>
                Back
              </Button>
              <Button onClick={() => submit(true)} disabled={assign.isPending}>
                {assign.isPending && <Loader2 className="size-4 animate-spin" />} Assign anyway
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={handleClose}>
                Close
              </Button>
              <Button onClick={() => submit(false)} disabled={!selected || assign.isPending}>
                {assign.isPending && <Loader2 className="size-4 animate-spin" />}
                {selected ? `Assign ${selected.name}` : 'Choose someone'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
