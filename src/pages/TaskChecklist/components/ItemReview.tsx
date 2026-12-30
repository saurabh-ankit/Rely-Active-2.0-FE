import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useReviewTaskItemMutation } from '@/hooks/react-query/taskChecklist'
import type { TaskOccurrenceItem } from '@/lib/types/taskChecklist'
import { formatDateTime, personName } from '../constants'

/** Where a checklist item stands with the reporting admin, and their Approve / Reject buttons. */
export default function ItemReview({ occurrenceId, item }: { occurrenceId: string; item: TaskOccurrenceItem }) {
  const review = useReviewTaskItemMutation()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const send = (decision: 'APPROVE' | 'REJECT') =>
    review.mutate({ id: occurrenceId, itemId: item.id, decision, ...(decision === 'REJECT' ? { reason } : {}) })

  const reviewer = item.reviewedByUser ? personName(item.reviewedByUser) : 'admin'

  return (
    <div className="mt-2 space-y-2 pl-7">
      {item.approvalStatus === 'APPROVED' && (
        <p className="text-[11px] font-semibold text-emerald-700">
          Approved by {reviewer} · {formatDateTime(item.reviewedAt)}
        </p>
      )}
      {item.approvalStatus === 'REJECTED' && (
        <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
          <strong>Rejected by {reviewer}</strong> · {formatDateTime(item.reviewedAt)}: {item.rejectionReason}
        </p>
      )}
      {item.status === 'DONE' && item.approvalStatus !== 'APPROVED' && (
        <p className="text-[11px] font-semibold text-amber-700">Waiting approval</p>
      )}

      {item.canReview &&
        (rejecting ? (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for rejecting"
              aria-label="Reason for rejecting"
              className="h-8 min-w-48 flex-1 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={!reason.trim() || review.isPending}
              onClick={() => send('REJECT')}
            >
              Confirm reject
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setRejecting(false)}>
              Back
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              className="bg-emerald-600 text-white hover:bg-emerald-700"
              disabled={review.isPending}
              onClick={() => send('APPROVE')}
            >
              Approve
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setRejecting(true)}>
              Reject
            </Button>
          </div>
        ))}
    </div>
  )
}
