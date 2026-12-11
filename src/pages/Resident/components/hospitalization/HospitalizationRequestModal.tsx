import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { SaveButton } from '@/components/common/SaveButton'
import { useCreateHospitalizationRequestMutation } from '@/hooks/react-query/hospitalization'

interface HospitalizationRequestModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  residentId: string
}

const EMPTY_FORM = {
  reasonForHospitalization: '',
  doctorSuggestedHospital: '',
  internalNotes: '',
  isDoctorApprovalNeeded: true,
}

const Optional = () => <span className="text-xs font-normal text-gray-400"> (Optional)</span>

/** The form is mounted only while the dialog is open, so it starts empty every time. */
const HospitalizationRequestForm: React.FC<{ residentId: string; onClose: () => void }> = ({ residentId, onClose }) => {
  const [form, setForm] = useState(EMPTY_FORM)
  const createRequest = useCreateHospitalizationRequestMutation(residentId)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    createRequest.mutate(
      {
        isDoctorApprovalNeeded: form.isDoctorApprovalNeeded,
        reasonForHospitalization: form.reasonForHospitalization.trim() || undefined,
        doctorSuggestedHospital: form.doctorSuggestedHospital.trim() || undefined,
        internalNotes: form.internalNotes.trim() || undefined,
      },
      { onSuccess: onClose },
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-center justify-between gap-4 rounded-xl border bg-gray-50 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-gray-900">Require Doctor Approval</p>
          <p className="text-xs text-gray-500">If enabled, the request must be reviewed and approved by a doctor.</p>
        </div>
        <Switch
          checked={form.isDoctorApprovalNeeded}
          onCheckedChange={(checked) => setForm((prev) => ({ ...prev, isDoctorApprovalNeeded: checked }))}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="hosp-reason">
          Reason for Hospitalization
          <Optional />
        </Label>
        <Textarea
          id="hosp-reason"
          rows={3}
          maxLength={5000}
          placeholder="Enter reason for hospitalization..."
          value={form.reasonForHospitalization}
          onChange={(e) => setForm((prev) => ({ ...prev, reasonForHospitalization: e.target.value }))}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="hosp-hospital">
          Doctor Suggested Hospital
          <Optional />
        </Label>
        <Input
          id="hosp-hospital"
          maxLength={500}
          placeholder="Enter suggested hospital..."
          value={form.doctorSuggestedHospital}
          onChange={(e) => setForm((prev) => ({ ...prev, doctorSuggestedHospital: e.target.value }))}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="hosp-notes">
          Internal Notes
          <Optional />
        </Label>
        <Textarea
          id="hosp-notes"
          rows={3}
          maxLength={5000}
          placeholder="Enter any internal notes..."
          value={form.internalNotes}
          onChange={(e) => setForm((prev) => ({ ...prev, internalNotes: e.target.value }))}
        />
      </div>

      <div className="flex justify-center gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onClose} className="min-w-32">
          Cancel
        </Button>
        <SaveButton type="submit" saving={createRequest.isPending} className="min-w-32">
          Create Request
        </SaveButton>
      </div>
    </form>
  )
}

export const HospitalizationRequestModal: React.FC<HospitalizationRequestModalProps> = ({
  open,
  onOpenChange,
  residentId,
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Initiate Hospitalization Request</DialogTitle>
      </DialogHeader>
      <HospitalizationRequestForm residentId={residentId} onClose={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>
)
