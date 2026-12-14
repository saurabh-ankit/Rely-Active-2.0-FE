import { useState } from 'react'
import { format } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SaveButton } from '@/components/common/SaveButton'
import { useInitiateMccdMutation } from '@/hooks/react-query/lifeRecord'

interface InitiateMccdModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  residentId: string
  personName: string
}

/** Mounted only while open, so it starts at the current date and time each time. */
const InitiateMccdForm = ({
  residentId,
  personName,
  onClose,
}: Omit<InitiateMccdModalProps, 'open' | 'onOpenChange'> & {
  onClose: () => void
}) => {
  const initiate = useInitiateMccdMutation(residentId)
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [time, setTime] = useState(() => format(new Date(), 'HH:mm'))
  const [error, setError] = useState<string | null>(null)

  const handleConfirm = () => {
    if (!date || !time) return setError('Select both the date and the time')
    if (new Date(`${date}T${time}`) > new Date()) return setError('Date and time cannot be in the future')
    initiate.mutate({ date, time }, { onSuccess: onClose })
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600 dark:text-gray-300">
        Are you sure you want to initiate the MCCD process for <span className="font-bold">{personName}</span>?
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="mccd-date">Date of Incident</Label>
        <Input
          id="mccd-date"
          type="date"
          max={format(new Date(), 'yyyy-MM-dd')}
          value={date}
          onChange={(e) => {
            setDate(e.target.value)
            setError(null)
          }}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="mccd-time">Time of Incident</Label>
        <Input
          id="mccd-time"
          type="time"
          value={time}
          onChange={(e) => {
            setTime(e.target.value)
            setError(null)
          }}
        />
      </div>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      <div className="flex justify-center gap-3 pt-1">
        <Button type="button" variant="outline" onClick={onClose} className="min-w-32">
          Cancel
        </Button>
        <SaveButton
          type="button"
          onClick={handleConfirm}
          saving={initiate.isPending}
          className="min-w-32 bg-red-600 text-white hover:bg-red-700"
        >
          Confirm MCCD Initiation
        </SaveButton>
      </div>
    </div>
  )
}

export const InitiateMccdModal = ({ open, onOpenChange, residentId, personName }: InitiateMccdModalProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Initiate MCCD Process</DialogTitle>
      </DialogHeader>
      <InitiateMccdForm residentId={residentId} personName={personName} onClose={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>
)
