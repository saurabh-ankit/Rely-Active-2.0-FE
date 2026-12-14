import { Clock, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { HospitalizationRequest } from '@/lib/types/hospitalization'

interface HospitalizationPendingCardProps {
  request: HospitalizationRequest
  canReview: boolean
  onReview: () => void
  onCancel?: () => void
  noun?: 'resident' | 'family member'
}

/** Shown on the resident page while a hospitalization request is waiting for its note. */
export const HospitalizationPendingCard: React.FC<HospitalizationPendingCardProps> = ({
  request,
  canReview,
  onReview,
  onCancel,
  noun = 'resident',
}) => {
  const acknowledged = !!request.acknowledgedAt
  // A request the doctor raised from their app carries their own approval.
  const raisedByDoctor = acknowledged && request.initiatedByName === request.acknowledgedByName
  const approvedAt = request.acknowledgedAt
    ? new Date(request.acknowledgedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : ''
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-yellow-300 bg-yellow-50 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-yellow-100 text-amber-700">
          <Clock className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-amber-900">
              {acknowledged
                ? `${raisedByDoctor ? 'Requested' : 'Approved'} by Dr. ${request.acknowledgedByName ?? request.initiatingPhysicianName ?? ''}`.trim()
                : request.isDoctorApprovalNeeded
                  ? 'Waiting for Doctor Review'
                  : 'Hospitalization Request'}
            </h3>
            <span className="rounded-full border border-yellow-300 bg-yellow-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
              Hospitalization request pending
            </span>
          </div>
          <p className="text-xs text-amber-800">
            {acknowledged
              ? `${raisedByDoctor ? 'Requested' : 'Approved'} on ${approvedAt}. Hospitalization request is pending note creation before ${noun} transfer.`
              : `Hospitalization request is pending ${request.isDoctorApprovalNeeded ? 'doctor review & ' : ''}note creation before ${noun} transfer.`}
          </p>
          {request.reasonForHospitalization && (
            <p className="text-xs text-amber-800">
              <span className="font-semibold">Reason:</span> {request.reasonForHospitalization}
            </p>
          )}
          {request.doctorSuggestedHospital && (
            <p className="text-xs text-amber-800">
              <span className="font-semibold">Suggested hospital:</span> {request.doctorSuggestedHospital}
            </p>
          )}
        </div>
      </div>
      {canReview && (
        <div className="flex shrink-0 items-center gap-2">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel Request
            </Button>
          )}
          <Button type="button" onClick={onReview} className="gap-2">
            <FileText className="h-4 w-4" />
            Review &amp; Create Note
          </Button>
        </div>
      )}
    </div>
  )
}
