import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { FileText, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { BackButton } from '@/components/common/BackButton'
import { SaveButton } from '@/components/common/SaveButton'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import {
  useHospitalizationHistoryQuery,
  useMarkResidentReturnedMutation,
  useSaveDischargeDraftMutation,
} from '@/hooks/react-query/hospitalization'
import type { HospitalizationRequest } from '@/lib/types/hospitalization'
import { cn, getFileUrl } from '@/lib/utils'
import { HospitalMccdForm } from '../mccd/HospitalMccdForm'
import { onlyLetters } from './hospitalizationNoteUtils'
import { personDetailsUrl, useHospitalizationPatient } from './useHospitalizationPatient'

const MAX_FILE_BYTES = 10 * 1024 * 1024
const MAX_DOCUMENTS = 10

const todayYmd = () => format(new Date(), 'yyyy-MM-dd')

interface ReturnForm {
  dischargeDate: string
  dischargeTime: string
  dischargeDisposition: string
  dischargeCondition: string
  dischargeNotes: string
  primaryDiagnosis: string
  secondaryDiagnoses: string
  proceduresPerformed: string
  dischargeMedications: string
  medicationChanges: string
  followUpDoctor: string
  followUpDate: string
  followUpInstructions: string
  activityRestrictions: string
  dietInstructions: string
  hospitalCourseSummary: string
  patientEducationProvided: string
  warningSignsToWatchFor: string
  dischargingPhysicianName: string
  dischargingPhysicianSignatureDate: string
}

const Panel: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <Card className="gap-4 rounded-2xl border p-5 shadow-xs">
    <h3 className="text-base font-bold text-gray-900">{title}</h3>
    {children}
  </Card>
)

const Field: React.FC<{ label: string; htmlFor: string; error?: string | false; children: React.ReactNode }> = ({
  label,
  htmlFor,
  error,
  children,
}) => (
  <div className="space-y-1.5">
    <Label htmlFor={htmlFor} className="text-sm font-semibold text-gray-800">
      {label}
    </Label>
    {children}
    {error && <p className="text-xs text-red-600">{error}</p>}
  </div>
)

const ReturnEditor: React.FC<{ residentId: string; admittedOn: string | null; current: HospitalizationRequest }> = ({
  residentId,
  admittedOn,
  current,
}) => {
  const navigate = useNavigate()
  const markReturned = useMarkResidentReturnedMutation(residentId)
  const saveDraft = useSaveDischargeDraftMutation(residentId)
  const fileInput = useRef<HTMLInputElement>(null)
  const detailsUrl = personDetailsUrl(residentId)

  // Starts from the saved draft, if there is one.
  const [form, setForm] = useState<ReturnForm>(() => ({
    dischargeDate: current.dischargeDate ?? todayYmd(),
    dischargeTime: current.dischargeTime ?? '',
    dischargeDisposition: current.dischargeDisposition ?? '',
    dischargeCondition: current.dischargeCondition ?? '',
    dischargeNotes: current.dischargeNotes ?? '',
    primaryDiagnosis: current.primaryDiagnosis ?? '',
    secondaryDiagnoses: current.secondaryDiagnoses ?? '',
    proceduresPerformed: current.proceduresPerformed ?? '',
    dischargeMedications: current.dischargeMedications ?? '',
    medicationChanges: current.medicationChanges ?? '',
    followUpDoctor: current.followUpDoctor ?? '',
    followUpDate: current.followUpDate ?? '',
    followUpInstructions: current.followUpInstructions ?? '',
    activityRestrictions: current.activityRestrictions ?? '',
    dietInstructions: current.dietInstructions ?? '',
    hospitalCourseSummary: current.hospitalCourseSummary ?? '',
    patientEducationProvided: current.patientEducationProvided ?? '',
    warningSignsToWatchFor: current.warningSignsToWatchFor ?? '',
    dischargingPhysicianName: current.dischargingPhysicianName ?? '',
    dischargingPhysicianSignatureDate: current.dischargingPhysicianSignatureDate ?? '',
  }))
  const [removedDocumentIds, setRemovedDocumentIds] = useState<string[]>([])
  const [files, setFiles] = useState<File[]>([])
  const [showErrors, setShowErrors] = useState(false)
  const [markMccd, setMarkMccd] = useState(false)

  const set = <K extends keyof ReturnForm>(key: K, value: ReturnForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))
  const bind = (key: keyof ReturnForm) => ({
    id: `return-${key}`,
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value),
  })

  const dateError = useMemo(() => {
    if (!form.dischargeDate) return 'Discharge date is required'
    if (admittedOn && form.dischargeDate < admittedOn) return 'Discharge date cannot be before the hospitalization date'
    return false
  }, [form.dischargeDate, admittedOn])

  const signatureError = useMemo(() => {
    const date = form.dischargingPhysicianSignatureDate
    if (date && admittedOn && date < admittedOn) return 'Signature date cannot be before the hospitalization date'
    return false
  }, [form.dischargingPhysicianSignatureDate, admittedOn])

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const accepted = Array.from(list).filter((file) => {
      if (file.size > MAX_FILE_BYTES) {
        toast.error(`${file.name} is larger than 10MB`)
        return false
      }
      return true
    })
    if (files.length + accepted.length > MAX_DOCUMENTS) {
      toast.error(`You can attach at most ${MAX_DOCUMENTS} documents`)
      return
    }
    setFiles((prev) => [...prev, ...accepted])
  }

  const buildData = () => {
    const data = new FormData()
    for (const [key, value] of Object.entries(form)) data.append(key, value)
    for (const file of files) data.append('dischargeDocuments', file)
    if (removedDocumentIds.length > 0) data.append('removeDocumentIds', removedDocumentIds.join(','))
    return data
  }

  const savedDocuments = current.dischargeDocuments.filter((d) => !removedDocumentIds.includes(d.id))
  const isBusy = markReturned.isPending || saveDraft.isPending

  const handleSaveDraft = () => {
    setShowErrors(true)
    const error = dateError || signatureError
    if (error && form.dischargeDate) {
      toast.error(error)
      return
    }
    saveDraft.mutate(buildData(), {
      onSuccess: () => {
        setFiles([])
        setRemovedDocumentIds([])
      },
    })
  }

  const handleSave = () => {
    setShowErrors(true)
    if (dateError) {
      toast.error(dateError)
      return
    }
    if (signatureError) {
      toast.error(signatureError)
      return
    }
    markReturned.mutate(buildData(), { onSuccess: () => navigate(detailsUrl) })
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 pb-16">
      <div className="flex items-center justify-between gap-3">
        <BackButton onClick={() => navigate(detailsUrl)}>Back to Details</BackButton>
        {!markMccd && (
          <div className="flex items-center gap-2">
            <SaveButton
              type="button"
              variant="outline"
              saving={saveDraft.isPending}
              disabled={isBusy}
              onClick={handleSaveDraft}
            >
              Save Draft
            </SaveButton>
            <SaveButton
              type="button"
              saving={markReturned.isPending}
              disabled={isBusy}
              onClick={handleSave}
              className="gap-2 bg-green-600 hover:bg-green-700"
            >
              <FileText className="h-4 w-4" />
              Save &amp; Mark Returned
            </SaveButton>
          </div>
        )}
      </div>

      <Card className="flex-row items-center justify-between gap-3 rounded-2xl border p-4 shadow-xs">
        <Label htmlFor="return-markMccd" className="text-sm font-semibold text-gray-800">
          Mark MCCD
        </Label>
        <Switch id="return-markMccd" checked={markMccd} onCheckedChange={setMarkMccd} />
      </Card>

      {markMccd ? (
        <HospitalMccdForm residentId={residentId} onSaved={() => navigate(detailsUrl)} />
      ) : (
        <>
          <Panel title="Discharge Information">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Discharge Date" htmlFor="return-dischargeDate" error={showErrors && dateError}>
                <Input type="date" max={todayYmd()} min={admittedOn ?? undefined} {...bind('dischargeDate')} />
              </Field>
              <Field label="Discharge Time" htmlFor="return-dischargeTime">
                <Input type="time" {...bind('dischargeTime')} />
              </Field>
              <Field label="Disposition" htmlFor="return-dischargeDisposition">
                <Input
                  maxLength={255}
                  placeholder="e.g., Home, Rehab, Another hospital"
                  {...bind('dischargeDisposition')}
                />
              </Field>
            </div>
            <Field label="Condition at Discharge" htmlFor="return-dischargeCondition">
              <Input maxLength={255} placeholder="e.g., Stable, Improved, Unchanged" {...bind('dischargeCondition')} />
            </Field>
            <Field label="Internal Notes (optional)" htmlFor="return-dischargeNotes">
              <Textarea rows={3} maxLength={5000} placeholder="Notes about discharge..." {...bind('dischargeNotes')} />
            </Field>
          </Panel>

          <Panel title="Final Diagnosis & Procedures">
            <Field label="Primary Diagnosis" htmlFor="return-primaryDiagnosis">
              <Textarea rows={3} maxLength={5000} {...bind('primaryDiagnosis')} />
            </Field>
            <Field label="Secondary Diagnoses" htmlFor="return-secondaryDiagnoses">
              <Textarea rows={3} maxLength={5000} {...bind('secondaryDiagnoses')} />
            </Field>
            <Field label="Procedures & Interventions" htmlFor="return-proceduresPerformed">
              <Textarea rows={3} maxLength={5000} {...bind('proceduresPerformed')} />
            </Field>
          </Panel>

          <Panel title="Discharge Medications & Follow-up">
            <Field label="Discharge Medications" htmlFor="return-dischargeMedications">
              <Textarea rows={3} maxLength={5000} {...bind('dischargeMedications')} />
            </Field>
            <Field label="Medication Changes" htmlFor="return-medicationChanges">
              <Textarea rows={3} maxLength={5000} {...bind('medicationChanges')} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Follow-up Doctor" htmlFor="return-followUpDoctor">
                <Input
                  maxLength={255}
                  id="return-followUpDoctor"
                  value={form.followUpDoctor}
                  onChange={(e) => set('followUpDoctor', onlyLetters(e.target.value))}
                />
              </Field>
              <Field label="Follow-up Date" htmlFor="return-followUpDate">
                <Input type="date" min={form.dischargeDate || undefined} {...bind('followUpDate')} />
              </Field>
            </div>
            <Field label="Follow-up Instructions" htmlFor="return-followUpInstructions">
              <Textarea rows={3} maxLength={5000} {...bind('followUpInstructions')} />
            </Field>
          </Panel>

          <Panel title="Activity, Diet & Education">
            <Field label="Activity Restrictions" htmlFor="return-activityRestrictions">
              <Textarea rows={3} maxLength={5000} {...bind('activityRestrictions')} />
            </Field>
            <Field label="Diet Instructions" htmlFor="return-dietInstructions">
              <Textarea rows={3} maxLength={5000} {...bind('dietInstructions')} />
            </Field>
            <Field label="Hospital Course Summary" htmlFor="return-hospitalCourseSummary">
              <Textarea rows={3} maxLength={5000} {...bind('hospitalCourseSummary')} />
            </Field>
            <Field label="Patient Education Provided" htmlFor="return-patientEducationProvided">
              <Textarea rows={3} maxLength={5000} {...bind('patientEducationProvided')} />
            </Field>
            <Field label="Warning Signs to Watch For" htmlFor="return-warningSignsToWatchFor">
              <Textarea rows={3} maxLength={5000} {...bind('warningSignsToWatchFor')} />
            </Field>
          </Panel>

          <Panel title="Discharging Physician & Documents">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Physician Name" htmlFor="return-dischargingPhysicianName">
                <Input
                  maxLength={255}
                  id="return-dischargingPhysicianName"
                  value={form.dischargingPhysicianName}
                  onChange={(e) => set('dischargingPhysicianName', onlyLetters(e.target.value))}
                />
              </Field>
              <Field
                label="Signature Date"
                htmlFor="return-dischargingPhysicianSignatureDate"
                error={showErrors && signatureError}
              >
                <Input
                  type="date"
                  min={admittedOn ?? undefined}
                  max={todayYmd()}
                  {...bind('dischargingPhysicianSignatureDate')}
                />
              </Field>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-gray-800">Discharge Documents</Label>
              <Button
                type="button"
                variant="outline"
                className="w-full gap-2"
                onClick={() => fileInput.current?.click()}
              >
                <Upload className="h-4 w-4" />
                Upload Files
              </Button>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files)
                  e.target.value = ''
                }}
              />
              <p className="text-xs text-gray-500">PDF, JPG, PNG, DOC, DOCX (max 10MB per file)</p>
              {savedDocuments.length > 0 && (
                <ul className="space-y-1.5 text-sm">
                  {savedDocuments.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between rounded-lg border px-3 py-2">
                      <a
                        href={getFileUrl(doc.url)}
                        target="_blank"
                        rel="noreferrer"
                        className="truncate text-primary hover:underline"
                      >
                        {doc.name}
                      </a>
                      <button
                        type="button"
                        aria-label={`Remove ${doc.name}`}
                        onClick={() => setRemovedDocumentIds((prev) => [...prev, doc.id])}
                      >
                        <X className="h-4 w-4 text-gray-500" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {files.length > 0 && (
                <ul className="space-y-1.5 text-sm">
                  {files.map((file, index) => (
                    <li
                      key={`${file.name}-${index}`}
                      className={cn('flex items-center justify-between rounded-lg border px-3 py-2')}
                    >
                      <span className="truncate">{file.name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                      >
                        <X className="h-4 w-4 text-gray-500" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>
        </>
      )}
    </div>
  )
}

/** Discharge details for a hospitalized resident or family member; saving them marks that person as returned. */
export const HospitalizationReturnPage: React.FC = () => {
  const navigate = useNavigate()
  const { subjectId: residentId, patient, isLoading, noun, detailsUrl } = useHospitalizationPatient()
  const historyQuery = useHospitalizationHistoryQuery(residentId)

  if (!residentId) return null
  if (isLoading || historyQuery.isLoading) return <div className="p-8 text-center text-sm text-gray-500">Loading…</div>

  const current = (historyQuery.data ?? []).find((h) => h.status === 'hospitalised')

  if (!patient?.isHospitalized || !current) {
    return (
      <div className="space-y-4">
        <BackButton onClick={() => navigate(detailsUrl)}>Back</BackButton>
        <Card className="p-8 text-center text-sm font-semibold text-rose-700">This {noun} is not hospitalized.</Card>
      </div>
    )
  }

  // The day the current hospitalization started: the discharge cannot be earlier.
  const admittedOn = current?.submittedAt ? format(new Date(current.submittedAt), 'yyyy-MM-dd') : null
  return <ReturnEditor residentId={residentId} admittedOn={admittedOn} current={current} />
}

export default HospitalizationReturnPage
