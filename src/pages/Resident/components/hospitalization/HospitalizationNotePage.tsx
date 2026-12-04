import { useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { differenceInYears, format } from 'date-fns'
import { AlertTriangle, Building2, FileText, Printer, UploadCloud, User, X } from 'lucide-react'
import { toast } from 'sonner'
import { BackButton } from '@/components/common/BackButton'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  useHospitalizationHistoryQuery,
  useHospitalizationRequestQuery,
  useSaveHospitalizationNoteMutation,
  useSubmitHospitalizationNoteMutation,
} from '@/hooks/react-query/hospitalization'
import { useResidentClinicalQuery, useResidentLabReportsQuery } from '@/hooks/react-query/resident'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import type { HospitalizationRequest } from '@/lib/types/hospitalization'
import type { ResidentItem } from '@/lib/types'
import { HospitalizationCaregiverPicker } from './HospitalizationCaregiverPicker'
import { HospitalizationDataPreview } from './HospitalizationDataPreview'
import { personNoun } from '@/lib/clinicalSubject'
import { personDetailsUrl, useHospitalizationPatient } from './useHospitalizationPatient'
import { HospitalizationSubmittedDialog } from './HospitalizationSubmittedDialog'
import {
  INCLUDE_KEYS,
  TIME_RANGE_OPTIONS,
  buildNoteFormData,
  filterByRange,
  formFromRequest,
  onlyDigits,
  onlyLetters,
  PHONE_MAX_LENGTH,
  type HospitalizationNoteForm,
  type IncludeKey,
} from './hospitalizationNoteUtils'

const MAX_FILE_BYTES = 10 * 1024 * 1024
const MAX_DOCUMENTS = 10
const ACCEPTED_TYPES = '.pdf,.jpg,.jpeg,.png,.doc,.docx'

const Panel: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <Card className="gap-4 rounded-2xl border p-5 shadow-xs">
    <div>
      <h3 className="text-base font-bold text-gray-900">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-gray-500">{hint}</p>}
    </div>
    {children}
  </Card>
)

const Field: React.FC<{ label: string; required?: boolean; children: React.ReactNode; className?: string }> = ({
  label,
  required,
  children,
  className,
}) => (
  <div className={cn('space-y-1.5', className)}>
    <Label className="text-sm font-semibold text-gray-800">
      {label}
      {required && <span className="ml-1 text-red-500">*</span>}
    </Label>
    {children}
  </div>
)

interface IncludeOption {
  key: IncludeKey | null
  title: string
  description: (counts: { vitals: number; medications: number; notes: number; reports: number }) => string
  disabledReason?: string
}

const INCLUDE_OPTIONS: IncludeOption[] = [
  { key: 'includeVitals', title: 'Vital Signs', description: (c) => `Selected range - ${c.vitals} readings` },
  {
    key: 'includeMedications',
    title: 'Medications',
    description: (c) => `Current & selected range - ${c.medications} drugs`,
  },
  {
    key: null,
    title: 'Input/Output Chart',
    description: () => 'Fluid balance',
    disabledReason: 'Not available',
  },
  { key: 'includeDoctorNotes', title: "Doctor's Notes", description: (c) => `${c.notes} notes in range` },
  {
    key: 'includeLastHospitalization',
    title: 'Last Hospitalization',
    description: () => 'Most recent completed hospitalization',
  },
  { key: 'includeMedicalReports', title: 'Past Medical Reports', description: (c) => `${c.reports} reports in range` },
  {
    key: null,
    title: 'Pre-Admission Assessment',
    description: () => 'Assessment before admission',
    disabledReason: 'Not available',
  },
  {
    key: 'includeCriticalInfo',
    title: 'Critical Information',
    description: () => 'Allergies, flags, warnings, critical incidents',
  },
]

interface EditorProps {
  residentId: string
  requestId: string
  resident: ResidentItem | undefined
  request: HospitalizationRequest
}

const HospitalizationNoteEditor: React.FC<EditorProps> = ({ residentId, requestId, resident, request }) => {
  const navigate = useNavigate()
  const { user } = useAuth()

  const clinicalQuery = useResidentClinicalQuery(residentId)
  const labReportsQuery = useResidentLabReportsQuery(residentId)
  const historyQuery = useHospitalizationHistoryQuery(residentId)

  const saveNote = useSaveHospitalizationNoteMutation(residentId, requestId)
  const submitNote = useSubmitHospitalizationNoteMutation(residentId, requestId)

  const detailsUrl = personDetailsUrl(residentId)
  const noun = personNoun(residentId)

  // Starts from the saved note; the page is only rendered once the request has loaded.
  const [form, setForm] = useState<HospitalizationNoteForm>(() => {
    const profile = user?.profile
    const defaultDoctor = `${profile?.firstName ?? ''} ${profile?.lastName ?? ''}`.trim() || user?.username || ''
    return formFromRequest(request, defaultDoctor)
  })
  const [newFiles, setNewFiles] = useState<File[]>([])
  const [removedDocumentIds, setRemovedDocumentIds] = useState<string[]>([])
  const [showErrors, setShowErrors] = useState(false)
  const [submittedPdfUrl, setSubmittedPdfUrl] = useState<string | null>(null)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const previewData = useMemo(
    () => ({
      vitals: clinicalQuery.data?.vitals ?? [],
      medications: [...(clinicalQuery.data?.medications ?? []), ...(clinicalQuery.data?.insulin ?? [])],
      doctorNotes: clinicalQuery.data?.doctorNotes ?? [],
      allergies: clinicalQuery.data?.allergies ?? [],
      incidents: clinicalQuery.data?.incidents ?? [],
      labReports: labReportsQuery.data ?? [],
      // The latest hospitalization that has already ended.
      lastHospitalization: (historyQuery.data ?? []).find((h) => h.status === 'returned') ?? null,
    }),
    [clinicalQuery.data, labReportsQuery.data, historyQuery.data],
  )

  const isLocked = request.status === 'hospitalised' || request.status === 'returned'
  const counts = (() => {
    const f = filterByRange(previewData, form.timeRange)
    return {
      vitals: f.vitals.length,
      medications: f.medications.length,
      notes: f.doctorNotes.length,
      reports: f.labReports.length,
    }
  })()

  const set = <K extends keyof HospitalizationNoteForm>(key: K, value: HospitalizationNoteForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const setAllIncludes = (value: boolean | ((key: IncludeKey) => boolean)) =>
    setForm((prev) => {
      const next = { ...prev }
      for (const key of INCLUDE_KEYS) next[key] = typeof value === 'function' ? value(key) : value
      return next
    })

  const addFiles = (files: FileList | null) => {
    if (!files) return
    const accepted: File[] = []
    for (const file of Array.from(files)) {
      if (file.size > MAX_FILE_BYTES) {
        toast.error(`${file.name} is larger than 10MB`)
        continue
      }
      accepted.push(file)
    }
    const existing = request.documents.length - removedDocumentIds.length
    if (existing + newFiles.length + accepted.length > MAX_DOCUMENTS) {
      toast.error(`You can attach at most ${MAX_DOCUMENTS} documents`)
      return
    }
    setNewFiles((prev) => [...prev, ...accepted])
  }

  const reasonMissing = !form.reasonForHospitalization.trim()
  const doctorMissing = !form.initiatingPhysicianName.trim()

  const persist = () => saveNote.mutateAsync(buildNoteFormData(form, newFiles, removedDocumentIds))

  const handleSaveDraft = async () => {
    try {
      await persist()
      setNewFiles([])
      setRemovedDocumentIds([])
      toast.success('Draft saved')
    } catch {
      /* the mutation already showed the error */
    }
  }

  const handleSubmit = async () => {
    setShowErrors(true)
    if (reasonMissing || doctorMissing) {
      toast.error('Reason for hospitalization and doctor name are required')
      return
    }
    try {
      await saveNote.mutateAsync(buildNoteFormData(form, newFiles, removedDocumentIds))
      const result = await submitNote.mutateAsync()
      setSubmittedPdfUrl(result.data?.pdfUrl ?? null)
      setNewFiles([])
      setRemovedDocumentIds([])
      setIsSubmitted(true)
    } catch {
      /* the mutations already showed the error */
    }
  }

  const fullName = resident ? `${resident.firstName} ${resident.lastName ?? ''}`.trim() : ''
  const age = resident?.dob ? differenceInYears(new Date(), new Date(resident.dob)) : null
  const unitLabel = resident?.unit?.unit_number
    ? `Unit ${resident.unit.unit_number}${resident.property?.property_name ? ` · ${resident.property.property_name}` : ''}`
    : '—'
  const allergyNames = (clinicalQuery.data?.allergies ?? []).map((a) => a.name)

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 pb-16">
      <div className="print:hidden">
        <BackButton onClick={() => navigate(detailsUrl)}>Back to Details</BackButton>
      </div>

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <FileText className="h-6 w-6" />
            {noun === 'resident' ? 'Resident' : 'Family Member'} Hospitalization Note
          </h1>
          <p className="mt-1 text-sm text-gray-500">Short &amp; Fast Medical Records</p>
        </div>
        <p className="text-right text-xs text-gray-500">
          ID: {request.id.slice(0, 8).toUpperCase()}
          <br />
          {request.createdAt && `Created ${format(new Date(request.createdAt), 'MMM d, yyyy')}`}
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div>
          <p className="text-sm font-bold uppercase text-red-800">Allergies. Review before prescribing</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {allergyNames.length === 0 ? (
              <span className="rounded-full border border-red-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-red-700">
                None recorded
              </span>
            ) : (
              allergyNames.map((name) => (
                <span
                  key={name}
                  className="rounded-full border border-red-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-red-700"
                >
                  {name}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      <Card className="gap-4 rounded-2xl border p-5 shadow-xs">
        <div className="flex items-center gap-2 text-sm">
          <User className="h-4 w-4 text-gray-500" />
          <span className="font-bold">{fullName}</span>
          <span className="text-gray-500">
            {[
              resident?.gender ? resident.gender.charAt(0) + resident.gender.slice(1).toLowerCase() : null,
              age !== null ? `${age}Y` : null,
            ]
              .filter(Boolean)
              .join(' - ')}
          </span>
        </div>
        <div className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs uppercase text-gray-500">Date of birth</p>
            <p className="font-semibold">{resident?.dob ? format(new Date(resident.dob), 'MMM d, yyyy') : '—'}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-gray-500">Location</p>
            <p className="font-semibold">{unitLabel}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-gray-500">Blood group</p>
            <p className="font-semibold">{resident?.bloodGroup || '—'}</p>
          </div>
        </div>
      </Card>

      <Panel title="Reason for Hospitalization *">
        <Textarea
          rows={3}
          maxLength={5000}
          disabled={isLocked}
          aria-invalid={showErrors && reasonMissing}
          value={form.reasonForHospitalization}
          onChange={(e) => set('reasonForHospitalization', e.target.value)}
        />
        {showErrors && reasonMissing && <p className="text-xs text-red-600">Reason for hospitalization is required</p>}
      </Panel>

      <Panel title="Doctor Suggested Hospital">
        <Input
          maxLength={500}
          disabled={isLocked}
          placeholder="Enter suggested hospital..."
          value={form.doctorSuggestedHospital}
          onChange={(e) => set('doctorSuggestedHospital', e.target.value)}
        />
      </Panel>

      <Panel title="Initiating Physician">
        <Field label="Doctor Name" required>
          <Input
            maxLength={255}
            disabled={isLocked}
            aria-invalid={showErrors && doctorMissing}
            value={form.initiatingPhysicianName}
            onChange={(e) => set('initiatingPhysicianName', onlyLetters(e.target.value))}
          />
          {showErrors && doctorMissing && <p className="text-xs text-red-600">Doctor name is required</p>}
        </Field>
      </Panel>

      <Panel title="Hospital Details (Optional)">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hospital Name">
            <Input
              disabled={isLocked}
              placeholder="Enter hospital name"
              value={form.hospitalName}
              onChange={(e) => set('hospitalName', onlyLetters(e.target.value))}
            />
          </Field>
          <Field label="Phone Number">
            <Input
              disabled={isLocked}
              placeholder="Hospital phone"
              value={form.hospitalContact}
              inputMode="numeric"
              maxLength={PHONE_MAX_LENGTH}
              onChange={(e) => set('hospitalContact', onlyDigits(e.target.value))}
            />
          </Field>
          <Field label="Hospital Address" className="sm:col-span-2">
            <Textarea
              rows={2}
              disabled={isLocked}
              placeholder="Enter hospital address"
              value={form.hospitalAddress}
              onChange={(e) => set('hospitalAddress', e.target.value)}
            />
          </Field>
          <Field label="Email Address">
            <Input
              type="email"
              disabled={isLocked}
              placeholder="e.g. admissions@hospital.com"
              value={form.hospitalEmail}
              onChange={(e) => set('hospitalEmail', e.target.value)}
            />
          </Field>
          <Field label="Hospital Website">
            <Input
              disabled={isLocked}
              placeholder="www.hospital.com"
              value={form.hospitalWebsite}
              onChange={(e) => set('hospitalWebsite', e.target.value)}
            />
          </Field>
        </div>

        <div className="space-y-3 border-t pt-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-gray-800">
            <AlertTriangle className="h-4 w-4 text-red-500" />
            Emergency Ambulance Details
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Emergency Hotline">
              <Input
                disabled={isLocked}
                placeholder="e.g. 108"
                value={form.emergencyHotline}
                inputMode="numeric"
                maxLength={PHONE_MAX_LENGTH}
                onChange={(e) => set('emergencyHotline', onlyDigits(e.target.value))}
              />
            </Field>
            <Field label="Direct Line">
              <Input
                disabled={isLocked}
                value={form.ambulanceDirectLine}
                inputMode="numeric"
                maxLength={PHONE_MAX_LENGTH}
                onChange={(e) => set('ambulanceDirectLine', onlyDigits(e.target.value))}
              />
            </Field>
            <Field label="Mobile Number">
              <Input
                disabled={isLocked}
                value={form.ambulanceMobile}
                inputMode="numeric"
                maxLength={PHONE_MAX_LENGTH}
                onChange={(e) => set('ambulanceMobile', onlyDigits(e.target.value))}
              />
            </Field>
          </div>
          <div className="space-y-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
            <p className="text-sm font-semibold text-indigo-800">
              Ambulance Driver <span className="text-xs font-normal text-gray-500">(Optional)</span>
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Driver Name">
                <Input
                  disabled={isLocked}
                  placeholder="e.g. Raju Kumar"
                  value={form.ambulanceDriverName}
                  onChange={(e) => set('ambulanceDriverName', onlyLetters(e.target.value))}
                />
              </Field>
              <Field label="Driver Phone">
                <Input
                  disabled={isLocked}
                  placeholder="e.g. 9876543210"
                  value={form.ambulanceDriverPhone}
                  inputMode="numeric"
                  maxLength={PHONE_MAX_LENGTH}
                  onChange={(e) => set('ambulanceDriverPhone', onlyDigits(e.target.value))}
                />
              </Field>
            </div>
            <Field label="Pickup Address">
              <Input
                disabled={isLocked}
                placeholder="e.g. Care Center Block A, Main Gate"
                value={form.ambulancePickupAddress}
                onChange={(e) => set('ambulancePickupAddress', e.target.value)}
              />
            </Field>
            <Field label="Ambulance Notes">
              <Textarea
                rows={3}
                disabled={isLocked}
                placeholder="e.g. Patient requires oxygen support during transit"
                value={form.ambulanceNotes}
                onChange={(e) => set('ambulanceNotes', e.target.value)}
              />
            </Field>
          </div>
        </div>
      </Panel>

      <Panel title="Select Time Range">
        <div className="flex flex-wrap gap-2">
          {TIME_RANGE_OPTIONS.map((option) => (
            <Button
              key={option.value}
              type="button"
              size="sm"
              variant={form.timeRange === option.value ? 'default' : 'outline'}
              disabled={isLocked}
              onClick={() => set('timeRange', option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={isLocked} onClick={() => setAllIncludes(true)}>
            Select All
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isLocked}
            onClick={() => setAllIncludes((key) => key === 'includeCriticalInfo')}
          >
            Select Critical Only
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={isLocked} onClick={() => setAllIncludes(false)}>
            Clear Selection
          </Button>
        </div>
      </Panel>

      <Panel title="Select Data to Include">
        <div className="grid gap-3 sm:grid-cols-2">
          {INCLUDE_OPTIONS.map((option) => {
            const unavailable = option.key === null
            const checked = option.key ? form[option.key] : false
            const inputId = `hosp-include-${option.title.replace(/\W+/g, '-').toLowerCase()}`
            return (
              <div
                key={option.title}
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-3',
                  unavailable ? 'opacity-60' : 'hover:bg-gray-50',
                )}
              >
                <Checkbox
                  id={inputId}
                  checked={checked}
                  disabled={unavailable || isLocked}
                  onCheckedChange={(value) => option.key && set(option.key, value === true)}
                  className="mt-0.5"
                />
                <Label
                  htmlFor={inputId}
                  className={cn('flex-col items-start gap-0.5', unavailable ? 'cursor-not-allowed' : 'cursor-pointer')}
                >
                  <span className="text-sm font-semibold text-gray-900">{option.title}</span>
                  <span className="text-xs font-normal text-gray-500">
                    {option.disabledReason ?? option.description(counts)}
                  </span>
                </Label>
              </div>
            )
          })}
        </div>
      </Panel>

      <Panel title="Selected Data Details">
        <HospitalizationDataPreview form={form} data={previewData} />
      </Panel>

      <Panel
        title="Assign Caregiver / Nurse (Optional)"
        hint="Select one or more employees. Medical roles are listed first."
      >
        <HospitalizationCaregiverPicker
          locationId={resident?.locId}
          selectedIds={form.assignedCaregiverUserIds}
          onChange={(ids) => set('assignedCaregiverUserIds', ids)}
          disabled={isLocked}
        />
      </Panel>

      <Panel title="Upload Documents">
        <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-3 text-xs text-amber-800">
          Upload relevant medical documents, lab reports, imaging results, or discharge papers. Files are uploaded when
          you save the note.
        </div>
        <button
          type="button"
          disabled={isLocked}
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            addFiles(e.dataTransfer.files)
          }}
          className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center hover:bg-gray-50"
        >
          <UploadCloud className="h-8 w-8 text-gray-400" />
          <span className="text-sm font-semibold text-primary">Click to upload or drag and drop files here</span>
          <span className="text-xs text-gray-500">Supported: PDF, JPG, PNG, DOC, DOCX (Max 10MB per file)</span>
        </button>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={ACCEPTED_TYPES}
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files)
            e.target.value = ''
          }}
        />
        {(request.documents.some((d) => !removedDocumentIds.includes(d.id)) || newFiles.length > 0) && (
          <ul className="space-y-1.5 text-sm">
            {request.documents
              .filter((d) => !removedDocumentIds.includes(d.id))
              .map((doc) => (
                <li key={doc.id} className="flex items-center justify-between rounded-lg border px-3 py-2">
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate font-medium text-primary hover:underline"
                  >
                    {doc.name}
                  </a>
                  {!isLocked && (
                    <button
                      type="button"
                      aria-label={`Remove ${doc.name}`}
                      onClick={() => setRemovedDocumentIds((p) => [...p, doc.id])}
                    >
                      <X className="h-4 w-4 text-gray-500" />
                    </button>
                  )}
                </li>
              ))}
            {newFiles.map((file, index) => (
              <li
                key={`${file.name}-${index}`}
                className="flex items-center justify-between rounded-lg border px-3 py-2"
              >
                <span className="truncate">{file.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setNewFiles((p) => p.filter((_, i) => i !== index))}
                >
                  <X className="h-4 w-4 text-gray-500" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Additional Notes & Instructions"
        hint="Clinical Notes / Special Instructions / Handover Information"
      >
        <Textarea
          rows={5}
          maxLength={2000}
          disabled={isLocked}
          placeholder="Enter any additional clinical notes, special instructions, handover information, or important remarks here."
          value={form.additionalNotes}
          onChange={(e) => set('additionalNotes', e.target.value)}
        />
        <p className="text-right text-xs text-gray-500">{form.additionalNotes.length}/2000 characters</p>
      </Panel>

      <div className="flex flex-wrap items-center justify-end gap-3 print:hidden">
        <Button type="button" variant="outline" className="gap-2" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Print Note
        </Button>
        {!isLocked && (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={saveNote.isPending || submitNote.isPending}
              onClick={handleSaveDraft}
            >
              Save Draft
            </Button>
            <SaveButton
              type="button"
              saving={saveNote.isPending || submitNote.isPending}
              onClick={handleSubmit}
              className="gap-2"
            >
              <Building2 className="h-4 w-4" />
              Submit &amp; Approve Hospitalization
            </SaveButton>
          </>
        )}
      </div>
      <HospitalizationSubmittedDialog
        noun={noun}
        open={isSubmitted}
        pdfUrl={submittedPdfUrl ?? request.pdfUrl}
        onClose={() => navigate(detailsUrl)}
        // Leaves the note page; the details page opens Pause Services.
        onPauseServices={() => navigate(detailsUrl, { replace: true, state: { openPauseServices: true } })}
      />
    </div>
  )
}

/** Loads the person and the request, then shows the note editor. */
export const HospitalizationNotePage: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const requestId = searchParams.get('requestId')

  const { subjectId: residentId, patient, isLoading, detailsUrl } = useHospitalizationPatient()
  const requestQuery = useHospitalizationRequestQuery(residentId, requestId)

  if (!residentId || !requestId) {
    return (
      <div className="space-y-4">
        <BackButton onClick={() => navigate(detailsUrl)}>Back</BackButton>
        <Card className="p-8 text-center text-sm font-semibold text-rose-700">
          No hospitalization request selected.
        </Card>
      </div>
    )
  }

  if (requestQuery.isError) {
    return (
      <div className="space-y-4">
        <BackButton onClick={() => navigate(detailsUrl)}>Back</BackButton>
        <Card className="p-8 text-center text-sm font-semibold text-rose-700">
          Could not load this hospitalization request.
        </Card>
      </div>
    )
  }

  if (isLoading || requestQuery.isLoading || !requestQuery.data) {
    return <div className="p-8 text-center text-sm text-gray-500">Loading hospitalization note…</div>
  }

  return (
    <HospitalizationNoteEditor
      residentId={residentId}
      requestId={requestId}
      resident={patient}
      request={requestQuery.data}
    />
  )
}

export default HospitalizationNotePage
