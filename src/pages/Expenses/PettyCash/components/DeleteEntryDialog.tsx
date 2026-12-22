import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useDeletePettyCashEntry } from '@/hooks/react-query/pettyCash'
import type { PettyCashEntry } from '@/lib/types/pettyCash'
import { formatCurrencyINR } from '../constants'

interface DeleteEntryDialogProps {
  entry: PettyCashEntry
  onClose: () => void
}

/** Deleting needs a reason; a split entry goes as a whole. Mount fresh for each entry. */
const DeleteEntryDialog = ({ entry, onClose }: DeleteEntryDialogProps) => {
  const [reason, setReason] = useState('')
  const mutation = useDeletePettyCashEntry()
  const trimmed = reason.trim()

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete petty cash entry?</DialogTitle>
          <DialogDescription>
            {entry.allocationGroupId
              ? 'This entry was split across categories, so every part of it will be deleted. '
              : ''}
            {entry.type === 'ADD' ? 'Added' : 'Spent'} {formatCurrencyINR(entry.amount)} on {entry.category}. It leaves
            the totals but stays on record as deleted.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="pc-delete-reason">
            Reason <span className="text-red-500">*</span>
          </Label>
          <Textarea
            id="pc-delete-reason"
            rows={3}
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why is this entry being deleted?"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!trimmed || mutation.isPending}
            onClick={() => mutation.mutate({ id: entry.id, reason: trimmed }, { onSuccess: onClose })}
          >
            {mutation.isPending ? 'Deleting...' : 'Delete'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default DeleteEntryDialog
