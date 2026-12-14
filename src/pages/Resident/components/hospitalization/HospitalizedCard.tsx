import { Hospital, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface HospitalizedCardProps {
  canReturn: boolean
  onMarkReturned: () => void
  noun?: 'resident' | 'family member'
}

/** Shown on a person's page (resident or family member) while they are in hospital. */
export const HospitalizedCard: React.FC<HospitalizedCardProps> = ({ canReturn, onMarkReturned, noun = 'resident' }) => (
  <div className="flex flex-col gap-4 rounded-2xl border border-fuchsia-300 bg-fuchsia-50 p-5 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex items-start gap-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fuchsia-100 text-fuchsia-700">
        <Hospital className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-bold text-fuchsia-900">
            {noun === 'resident' ? 'Resident' : 'Family Member'} Currently Hospitalized
          </h3>
          <span className="rounded-full border border-fuchsia-300 bg-fuchsia-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-fuchsia-900">
            Hospitalized
          </span>
        </div>
        <p className="text-xs text-fuchsia-800">
          The {noun} is currently admitted in hospital. Once the {noun} returns, click &quot;Mark Returned&quot; to
          record discharge details and resume care.
        </p>
      </div>
    </div>
    {canReturn && (
      <Button type="button" onClick={onMarkReturned} className="shrink-0 gap-2 bg-green-600 hover:bg-green-700">
        <Undo2 className="h-4 w-4" />
        Mark Returned
      </Button>
    )}
  </div>
)
