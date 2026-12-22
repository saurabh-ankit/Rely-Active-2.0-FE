import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useVoidAssetServicePayment, useVoidPoPayment } from '@/hooks/react-query/vendorPayment'
import type { AssetServicePayment, PoPayment } from '@/lib/types/vendorPayment'
import { formatCurrencyINR } from '../../constants'

interface VoidPoPaymentDialogProps {
  /** Whose payment it is: a purchase order's (default) or an asset service's. */
  kind?: 'PO' | 'ASSET'
  payment: PoPayment | AssetServicePayment
  onClose: () => void
}

/** Taking a payment back needs a reason. Mount fresh for each payment. */
const VoidPoPaymentDialog = ({ kind = 'PO', payment, onClose }: VoidPoPaymentDialogProps) => {
  const [reason, setReason] = useState('')
  const poMutation = useVoidPoPayment()
  const serviceMutation = useVoidAssetServicePayment()
  const mutation = kind === 'ASSET' ? serviceMutation : poMutation
  const owner = kind === 'ASSET' ? 'The service' : 'The purchase order'
  const trimmed = reason.trim()

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Void this payment?</DialogTitle>
          <DialogDescription>
            {payment.paymentNumber} · {formatCurrencyINR(payment.amountPaid)}. {owner} owes this amount again
            {payment.pettyCashId || payment.allocationGroupId
              ? ', and what it took from petty cash returns to the balance'
              : ''}
            .
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="po-void-reason">
            Reason <span className="text-red-500">*</span>
          </Label>
          <Textarea
            id="po-void-reason"
            rows={3}
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why is this payment being voided?"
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
            onClick={() => mutation.mutate({ paymentId: payment.id, reason: trimmed }, { onSuccess: onClose })}
          >
            {mutation.isPending ? 'Voiding...' : 'Void payment'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default VoidPoPaymentDialog
