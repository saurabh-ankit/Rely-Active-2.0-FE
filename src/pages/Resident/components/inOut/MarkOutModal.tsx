import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { SaveButton } from '@/components/common/SaveButton'
import { personNoun } from '@/lib/clinicalSubject'
import { useMarkOutMutation } from '@/hooks/react-query/residentInOut'
import { useAvailableServicesQuery } from '@/hooks/react-query/servicePause'
import { ServiceChecklist } from '../servicePause/ServiceChecklist'
import { itemKey } from '../servicePause/serviceGroups'

const Optional = () => <span className="text-xs font-normal text-gray-400"> (Optional)</span>

/** Mounted only while open, so it starts with every service ticked each time. */
const MarkOutForm = ({ residentId, onClose }: { residentId: string; onClose: () => void }) => {
  const available = useAvailableServicesQuery(residentId)
  const markOut = useMarkOutMutation(residentId)
  const items = useMemo(() => available.data ?? [], [available.data])
  // What was unticked is remembered, so everything is selected as soon as the list arrives.
  const [unticked, setUnticked] = useState<Set<string>>(new Set())
  const selected = new Set(items.map(itemKey).filter((key) => !unticked.has(key)))
  const [reason, setReason] = useState('')
  const [expectedReturnDate, setExpectedReturnDate] = useState('')
  const today = format(new Date(), 'yyyy-MM-dd')

  const handleMarkOut = () => {
    markOut.mutate(
      {
        items: items
          .filter((item) => selected.has(itemKey(item)))
          .map(({ serviceType, sourceId }) => ({ serviceType, sourceId })),
        reason: reason.trim() || undefined,
        expectedReturnDate: expectedReturnDate || undefined,
      },
      { onSuccess: onClose },
    )
  }

  return (
    <div className="flex h-[min(640px,calc(100dvh-10rem))] flex-col gap-4 overflow-y-auto">
      {available.isLoading || available.isError || items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-center text-sm text-gray-500">
          {available.isLoading
            ? 'Loading services…'
            : available.isError
              ? 'Could not load the services. Close and try again.'
              : `No active services to pause. The ${personNoun(residentId)} will just be marked out.`}
        </div>
      ) : (
        <ServiceChecklist
          items={items}
          selected={selected}
          onChange={(next) => setUnticked(new Set(items.map(itemKey).filter((key) => !next.has(key))))}
          hint={`The ticked services will be paused while the ${personNoun(residentId)} is out.`}
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="out-reason">
            Reason
            <Optional />
          </Label>
          <Textarea
            id="out-reason"
            rows={2}
            maxLength={1000}
            placeholder="e.g., Travelling, family visit..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="out-return-date">
            Expected return date
            <Optional />
          </Label>
          <Input
            id="out-return-date"
            type="date"
            min={today}
            value={expectedReturnDate}
            onChange={(e) => setExpectedReturnDate(e.target.value)}
          />
        </div>
      </div>

      <p className="text-xs text-gray-500">
        Paused days of food and care packages are credited on the next month's bill.
      </p>

      <div className="flex justify-center gap-3 pt-1">
        <Button type="button" variant="outline" onClick={onClose} className="min-w-32">
          Cancel
        </Button>
        <SaveButton
          type="button"
          onClick={handleMarkOut}
          saving={markOut.isPending}
          disabled={available.isLoading || available.isError || (!!expectedReturnDate && expectedReturnDate < today)}
          className="min-w-32"
        >
          {`Mark Out${selected.size ? ` (${selected.size})` : ''}`}
        </SaveButton>
      </div>
    </div>
  )
}

export const MarkOutModal = ({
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
        <DialogTitle>
          {personNoun(residentId) === 'resident' ? 'Mark Resident Out' : 'Mark Family Member Out'}
        </DialogTitle>
      </DialogHeader>
      <MarkOutForm residentId={residentId} onClose={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>
)
