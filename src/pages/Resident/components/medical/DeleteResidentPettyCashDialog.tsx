import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useDeleteResidentPettyCashEntry } from '@/hooks/react-query/residentPettyCash'
import type { ResidentPettyCashEntry } from '@/lib/types/residentPettyCash'
import { formatCurrencyINR } from '@/pages/Expenses/PettyCash/constants'

interface DeleteResidentPettyCashDialogProps {
  residentId: string
  entry: ResidentPettyCashEntry
  onClose: () => void
}

/** Deleting needs a reason. Mount fresh for each entry. */
export const DeleteResidentPettyCashDialog = ({ residentId, entry, onClose }: DeleteResidentPettyCashDialogProps) => {
  const [reason, setReason] = useState('')
  const mutation = useDeleteResidentPettyCashEntry(residentId)
  const trimmed = reason.trim()

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete petty cash entry?</DialogTitle>
          <DialogDescription>
            {entry.type === 'ADD' ? 'Added' : 'Spent'} {formatCurrencyINR(entry.amount)} on {entry.category}. It leaves
            the totals but stays on record as deleted.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="rpc-delete-reason">
            Reason <span className="text-red-500">*</span>
          </Label>
          <Textarea
            id="rpc-delete-reason"
            rows={3}
            maxLength={500}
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
