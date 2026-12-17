import React from 'react'
import { Hospital, Loader2, PauseCircle, PlayCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { clinicalSubjectId } from '@/lib/clinicalSubject'
import { useResumeServicesMutation } from '@/hooks/react-query/servicePause'
import type { ServiceAvailability } from '@/lib/types/medical'
import type { ServicePause } from '@/lib/types/servicePause'
import { cn } from '@/lib/utils'

export const PausedBadge: React.FC<{ className?: string; label?: string }> = ({ className, label = 'Paused' }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 rounded-full border border-orange-400 bg-orange-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-orange-800 dark:border-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
      className,
    )}
  >
    <PauseCircle className="h-3 w-3" />
    {label}
  </span>
)

/** Why a task can't be done right now: "Paused" or "Hospitalized". */
export const UnavailableBadge: React.FC<{ availability: ServiceAvailability }> = ({ availability }) =>
  availability.status === 'HOSPITALIZED' ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-purple-300 bg-purple-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-purple-800 dark:border-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
      <Hospital className="h-3 w-3" />
      Hospitalized
    </span>
  ) : (
    <PausedBadge />
  )

interface ResumeServiceButtonProps {
  pause: ServicePause
  label?: string
  className?: string
}

/** Resumes one paused service straight from the screen that shows it. */
export const ResumeServiceButton: React.FC<ResumeServiceButtonProps> = ({ pause, label = 'Resume', className }) => {
  const resume = useResumeServicesMutation(clinicalSubjectId(pause.residentId, pause.familyMemberId))
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => resume.mutate([pause.id])}
      disabled={resume.isPending}
      title={`Resume ${pause.sourceLabel}`}
      className={cn(
        'h-7 gap-1.5 rounded-md border-orange-300 bg-white px-2.5 text-[11px] font-bold text-orange-700 hover:bg-orange-50 hover:text-orange-800 cursor-pointer dark:bg-slate-900 dark:text-orange-300',
        className,
      )}
    >
      {resume.isPending ? <Loader2 className="size-3 animate-spin" /> : <PlayCircle className="size-3" />}
      {label}
    </Button>
  )
}
