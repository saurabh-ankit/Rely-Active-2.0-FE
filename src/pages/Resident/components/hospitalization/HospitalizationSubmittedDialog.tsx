import { CheckCircle2, FileText, PauseCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { getFileUrl } from '@/lib/utils'

interface HospitalizationSubmittedDialogProps {
  open: boolean
  pdfUrl: string | null
  onClose: () => void
  onPauseServices: () => void
  noun?: 'resident' | 'family member'
}

/** Shown after the hospitalization note is submitted and the person is marked hospitalized. */
export const HospitalizationSubmittedDialog: React.FC<HospitalizationSubmittedDialogProps> = ({
  open,
  pdfUrl,
  onClose,
  onPauseServices,
  noun = 'resident',
}) => (
  <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
    <DialogContent className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-green-600" />
          {noun === 'resident' ? 'Resident' : 'Family Member'} Hospitalized
        </DialogTitle>
        <DialogDescription>
          The {noun} has been marked as hospitalized and the hospitalization note has been saved successfully.
        </DialogDescription>
      </DialogHeader>
      <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please pause the ongoing services for this {noun} for the duration of the hospital stay. Paused services can be
        resumed at any time.
      </p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          className="gap-2"
          disabled={!pdfUrl}
          onClick={() => pdfUrl && window.open(getFileUrl(pdfUrl), '_blank', 'noopener,noreferrer')}
        >
          <FileText className="h-4 w-4" />
          View Generated Note (PDF)
        </Button>
        <Button type="button" className="gap-2" onClick={onPauseServices}>
          <PauseCircle className="h-4 w-4" />
          Pause Services
        </Button>
      </div>
    </DialogContent>
  </Dialog>
)
