import { useState } from 'react'
import { format } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { SaveButton } from '@/components/common/SaveButton'
import { personNoun } from '@/lib/clinicalSubject'
import { useMarkInMutation, useResidentInOutQuery } from '@/hooks/react-query/residentInOut'
import type { PausableServiceItem } from '@/lib/types/servicePause'
import { ServiceChecklist } from '../servicePause/ServiceChecklist'
import { itemKey } from '../servicePause/serviceGroups'

const fmtDateTime = (iso: string) => format(new Date(iso), 'dd MMM yyyy, h:mm a')

/** Mounted only while open, so it starts with every service ticked each time. */
const MarkInForm = ({ residentId, onClose }: { residentId: string; onClose: () => void }) => {
  const inOut = useResidentInOutQuery(residentId)
  const markIn = useMarkInMutation(residentId)
  const pauses = inOut.data?.pauses ?? []
  const items: PausableServiceItem[] = pauses.map((pause) => ({
    serviceType: pause.serviceType,
    sourceId: pause.sourceId,
    timeOfDay: pause.timeOfDay,
    label: pause.sourceLabel,
    detail: `Paused ${fmtDateTime(pause.pausedAt)}`,
    familyMemberId: null,
    familyMemberName: null,
  }))
  const [unticked, setUnticked] = useState<Set<string>>(new Set())
  const selected = new Set(items.map(itemKey).filter((key) => !unticked.has(key)))
  const [note, setNote] = useState('')
  const exit = inOut.data?.current

  const handleMarkIn = () => {
    markIn.mutate(
      {
        pauseIds: pauses.filter((pause) => selected.has(itemKey(pause))).map((pause) => pause.id),
        note: note.trim() || undefined,
      },
      { onSuccess: onClose },
    )
  }

  return (
    <div className="flex h-[min(640px,calc(100dvh-10rem))] flex-col gap-4 overflow-y-auto">
      {exit && (
        <p className="rounded-xl border bg-gray-50 px-3 py-2 text-xs text-gray-600">
          Out since <span className="font-semibold text-gray-800">{fmtDateTime(exit.outAt)}</span>
          {exit.outByName ? ` · marked by ${exit.outByName}` : ''}
          {exit.reason ? ` · ${exit.reason}` : ''}
        </p>
      )}

      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-center text-sm text-gray-500">
          {inOut.isLoading ? 'Loading services…' : 'No services are waiting to be resumed.'}
        </div>
      ) : (
        <ServiceChecklist
          items={items}
          selected={selected}
          onChange={(next) => setUnticked(new Set(items.map(itemKey).filter((key) => !next.has(key))))}
          hint={`Resume the services paused when the ${personNoun(residentId)} went out. Unticked ones stay paused.`}
        />
      )}

      <div className="space-y-1.5">
        <Label htmlFor="in-note">
          Note<span className="text-xs font-normal text-gray-400"> (Optional)</span>
        </Label>
        <Textarea id="in-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      <div className="flex justify-center gap-3 pt-1">
        <Button type="button" variant="outline" onClick={onClose} className="min-w-32">
          Cancel
        </Button>
        <SaveButton
          type="button"
          onClick={handleMarkIn}
          saving={markIn.isPending}
          disabled={!exit}
          className="min-w-32"
        >
          {selected.size ? `Resume (${selected.size}) & Mark In` : 'Mark In'}
        </SaveButton>
      </div>
    </div>
  )
}

export const MarkInModal = ({
  open,
  onOpenChange,
  residentId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  residentId: string
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Resume Services</DialogTitle>
      </DialogHeader>
      <MarkInForm residentId={residentId} onClose={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>
)
