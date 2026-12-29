import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useDeleteVendorPayment } from '@/hooks/react-query/vendorPayment'
import type { VendorPayment } from '@/lib/types/vendorPayment'
import { formatCurrencyINR } from '../../constants'
import { isNoVendorName } from '../../vendorConstants'

interface DeleteVendorPaymentDialogProps {
  record: VendorPayment
  onClose: () => void
}

/** Deleting needs a reason. Mount fresh for each record. */
const DeleteVendorPaymentDialog = ({ record, onClose }: DeleteVendorPaymentDialogProps) => {
  const [reason, setReason] = useState('')
  const mutation = useDeleteVendorPayment()
  const trimmed = reason.trim()
  const linkedToPettyCash = !!(record.pettyCashId || record.allocationGroupId)

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete expense?</DialogTitle>
          <DialogDescription>
            {record.paymentNumber} · {isNoVendorName(record.vendorName) ? record.particulars : record.vendorName} ·{' '}
            {formatCurrencyINR(record.payableAmount)}.{' '}
            {linkedToPettyCash
              ? 'The petty cash entries it was paid from are deleted too, so the money returns to the petty cash balance. '
              : ''}
            It leaves the totals but stays on record as deleted.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="vp-delete-reason">
            Reason <span className="text-red-500">*</span>
          </Label>
          <Textarea
            id="vp-delete-reason"
            rows={3}
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why is this expense being deleted?"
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
            onClick={() => mutation.mutate({ id: record.id, reason: trimmed }, { onSuccess: onClose })}
          >
            {mutation.isPending ? 'Deleting...' : 'Delete'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default DeleteVendorPaymentDialog
