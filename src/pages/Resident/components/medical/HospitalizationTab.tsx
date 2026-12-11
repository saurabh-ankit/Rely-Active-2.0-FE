import React, { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import type { DateRange } from 'react-day-picker'
import { CalendarDays, ChevronDown, ChevronUp, Download, Hospital, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useHospitalizationHistoryQuery } from '@/hooks/react-query/hospitalization'
import type { HospitalizationRequest, HospitalizationStatus } from '@/lib/types/hospitalization'
import { cn } from '@/lib/utils'
import { downloadHospitalizationDetailsPdfAPI } from '@/lib/services/hospitalizationService'
import FilePreviewModal from './FilePreviewModal'
import { ClinicalEmptyState, ClinicalErrorBanner, ClinicalLoadingState } from './ClinicalShared'

const STATUS_STYLES: Record<HospitalizationStatus, { label: string; className: string }> = {
  pending_doctor_review: { label: 'Pending Doctor Review', className: 'border-yellow-300 bg-yellow-50 text-amber-800' },
  hospitalization_pending: { label: 'Pending Note', className: 'border-yellow-300 bg-yellow-50 text-amber-800' },
  note_created: { label: 'Note Drafted', className: 'border-yellow-300 bg-yellow-50 text-amber-800' },
  hospitalised: { label: 'Hospitalised', className: 'border-red-200 bg-red-100 text-red-700' },
  returned: { label: 'Returned', className: 'border-emerald-200 bg-emerald-100 text-emerald-700' },
}

const fmtDateTime = (value: string | null | undefined) =>
  value ? format(new Date(value), 'MMM d, yyyy, hh:mm a') : '—'
const fmtDate = (value: string | null | undefined) => (value ? format(new Date(value), 'MMM d, yyyy') : '—')

const MetaItem: React.FC<{ label: string; value: string | null | undefined; bold?: boolean }> = ({
  label,
  value,
  bold,
}) =>
  value ? (
    <span className="text-xs text-gray-500">
      {label}: <span className={cn(bold && 'font-semibold text-gray-900 dark:text-gray-100')}>{value}</span>
    </span>
  ) : null

/** A "label ... value" row, as in the Timeline block of the details. */
const Row: React.FC<{ label: string; value: string | null | undefined }> = ({ label, value }) =>
  value ? (
    <div className="flex items-start justify-between gap-6 py-1.5 text-sm">
      <span className="shrink-0 text-gray-600 dark:text-gray-400">{label}</span>
      <span className="whitespace-pre-wrap text-right font-semibold text-gray-900 dark:text-gray-100">{value}</span>
    </div>
  ) : null

const DetailSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-1">
    <h4 className="text-base font-bold text-gray-900 dark:text-gray-100">{title}</h4>
    <div className="divide-y divide-gray-100 dark:divide-gray-800">{children}</div>
  </div>
)

type PreviewFn = (url: string, title: string) => void

const FileRows: React.FC<{
  label: string
  files: { id: string; name: string; url: string }[]
  onPreview: PreviewFn
}> = ({ label, files, onPreview }) =>
  files.length > 0 ? (
    <div className="flex items-start justify-between gap-6 py-1.5 text-sm">
      <span className="shrink-0 text-gray-600">{label}</span>
      <ul className="space-y-1 text-right">
        {files.map((file) => (
          <li key={file.id}>
            <button
              type="button"
              onClick={() => onPreview(file.url, file.name)}
              className="font-semibold text-[#005390] hover:underline"
            >
              {file.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  ) : null

const HospitalizationItem: React.FC<{
  item: HospitalizationRequest
  defaultOpen: boolean
  residentId: string
}> = ({ item, defaultOpen, residentId }) => {
  const [open, setOpen] = useState(defaultOpen)
  const [downloading, setDownloading] = useState(false)
  const [preview, setPreview] = useState<{ url: string; title: string } | null>(null)
  const onPreview: PreviewFn = (url, title) => setPreview({ url, title })
  const fetchDetailsPdf = async () => {
    try {
      return await downloadHospitalizationDetailsPdfAPI(residentId, item.id)
    } catch {
      toast.error('Could not generate the PDF')
      return null
    }
  }
  /** Opens the PDF in a new tab (the viewer's own download button saves it). */
  const handleDownloadPdf = async () => {
    // Opened first, inside the click, so the browser does not treat it as a blocked pop-up.
    const tab = window.open('', '_blank')
    setDownloading(true)
    const blob = await fetchDetailsPdf()
    setDownloading(false)
    if (!blob) {
      tab?.close()
      return
    }
    const url = URL.createObjectURL(blob)
    if (tab) tab.location.href = url
    else window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  const status = STATUS_STYLES[item.status]
  const returned = item.status === 'returned'
  const caregivers = item.caregivers
    .map((c) => c.name)
    .filter(Boolean)
    .join(', ')

  return (
    <div className="space-y-4 border-b border-gray-200 pb-6 last:border-b-0 dark:border-gray-800">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Hospital className="h-5 w-5 text-indigo-600" />
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
              {item.hospitalName || item.doctorSuggestedHospital || 'Hospital Name Not Available'}
            </h3>
            <span className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-bold', status.className)}>
              {status.label}
            </span>
            <span className="rounded-full border border-fuchsia-200 bg-fuchsia-50 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-700">
              {item.isDoctorApprovalNeeded ? 'Doctor Approval' : 'Direct Approval'}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <MetaItem label="Created" value={fmtDateTime(item.createdAt)} />
            {item.acknowledgedAt && <MetaItem label="Approved" value={fmtDateTime(item.acknowledgedAt)} />}
            <MetaItem label="Submitted" value={item.submittedAt ? fmtDateTime(item.submittedAt) : null} />
            {returned && <MetaItem label="Returned" value={fmtDateTime(item.returnedAt)} />}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <MetaItem label="Physician" value={item.initiatingPhysicianName} bold />
            <MetaItem label="Reason" value={item.reasonForHospitalization} bold />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-2 rounded-full"
            disabled={downloading}
            onClick={handleDownloadPdf}
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
            ) : (
              <Download className="h-4 w-4 text-teal-600" />
            )}
            <span className="text-xs font-semibold">{downloading ? 'Preparing…' : 'Download PDF'}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-2 rounded-full"
            onClick={() => setOpen((prev) => !prev)}
          >
            <span className="text-xs font-semibold">{open ? 'Hide Details' : 'Show Details'}</span>
            {open ? (
              <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
            )}
          </Button>
        </div>
      </div>

      {open && (
        <div className="space-y-6">
          <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">Full Details</h3>

          <DetailSection title="Timeline">
            <Row label="Initiated By:" value={item.initiatedByName ? `${item.initiatedByName}` : null} />
            <Row label="Created:" value={fmtDateTime(item.createdAt)} />
            <Row label="Submitted:" value={item.submittedAt ? fmtDateTime(item.submittedAt) : null} />
            <Row label="Returned:" value={returned ? fmtDateTime(item.returnedAt) : null} />
          </DetailSection>

          <DetailSection title="Hospitalization">
            <Row label="Reason:" value={item.reasonForHospitalization} />
            <Row label="Doctor Suggested Hospital:" value={item.doctorSuggestedHospital} />
            <Row label="Initiating Physician:" value={item.initiatingPhysicianName} />
            <Row label="Approved At:" value={item.acknowledgedAt ? fmtDateTime(item.acknowledgedAt) : null} />
            <Row label="Caregivers / Nurses:" value={caregivers} />
            <Row label="Additional Notes:" value={item.additionalNotes} />
            <Row label="Internal Notes:" value={item.internalNotes} />
            <FileRows label="Documents:" files={item.documents} onPreview={onPreview} />
          </DetailSection>

          {(item.hospitalName ||
            item.hospitalContact ||
            item.hospitalAddress ||
            item.hospitalEmail ||
            item.hospitalWebsite) && (
            <DetailSection title="Hospital Details">
              <Row label="Hospital Name:" value={item.hospitalName} />
              <Row label="Phone:" value={item.hospitalContact} />
              <Row label="Address:" value={item.hospitalAddress} />
              <Row label="Email:" value={item.hospitalEmail} />
              <Row label="Website:" value={item.hospitalWebsite} />
            </DetailSection>
          )}

          {(item.emergencyHotline ||
            item.ambulanceDirectLine ||
            item.ambulanceMobile ||
            item.ambulanceDriverName ||
            item.ambulanceDriverPhone ||
            item.ambulancePickupAddress ||
            item.ambulanceNotes) && (
            <DetailSection title="Emergency Ambulance">
              <Row label="Emergency Hotline:" value={item.emergencyHotline} />
              <Row label="Direct Line:" value={item.ambulanceDirectLine} />
              <Row label="Mobile:" value={item.ambulanceMobile} />
              <Row label="Driver:" value={item.ambulanceDriverName} />
              <Row label="Driver Phone:" value={item.ambulanceDriverPhone} />
              <Row label="Pickup Address:" value={item.ambulancePickupAddress} />
              <Row label="Notes:" value={item.ambulanceNotes} />
            </DetailSection>
          )}

          {returned && (
            <>
              <DetailSection title="Discharge">
                <Row label="Discharge Date:" value={item.dischargeDate ? fmtDate(item.dischargeDate) : null} />
                <Row label="Discharge Time:" value={item.dischargeTime} />
                <Row label="Disposition:" value={item.dischargeDisposition} />
                <Row label="Condition at Discharge:" value={item.dischargeCondition} />
                <Row label="Notes:" value={item.dischargeNotes} />
              </DetailSection>
              <DetailSection title="Final Diagnosis & Procedures">
                <Row label="Primary Diagnosis:" value={item.primaryDiagnosis} />
                <Row label="Secondary Diagnoses:" value={item.secondaryDiagnoses} />
                <Row label="Procedures & Interventions:" value={item.proceduresPerformed} />
              </DetailSection>
              <DetailSection title="Discharge Medications & Follow-up">
                <Row label="Discharge Medications:" value={item.dischargeMedications} />
                <Row label="Medication Changes:" value={item.medicationChanges} />
                <Row label="Follow-up Doctor:" value={item.followUpDoctor} />
                <Row label="Follow-up Date:" value={item.followUpDate ? fmtDate(item.followUpDate) : null} />
                <Row label="Follow-up Instructions:" value={item.followUpInstructions} />
              </DetailSection>
              <DetailSection title="Activity, Diet & Education">
                <Row label="Activity Restrictions:" value={item.activityRestrictions} />
                <Row label="Diet Instructions:" value={item.dietInstructions} />
                <Row label="Hospital Course Summary:" value={item.hospitalCourseSummary} />
                <Row label="Patient Education Provided:" value={item.patientEducationProvided} />
                <Row label="Warning Signs to Watch For:" value={item.warningSignsToWatchFor} />
              </DetailSection>
              <DetailSection title="Discharging Physician & Documents">
                <Row label="Physician Name:" value={item.dischargingPhysicianName} />
                <Row
                  label="Signature Date:"
                  value={
                    item.dischargingPhysicianSignatureDate ? fmtDate(item.dischargingPhysicianSignatureDate) : null
                  }
                />
                <FileRows label="Discharge Documents:" files={item.dischargeDocuments} onPreview={onPreview} />
              </DetailSection>
            </>
          )}
        </div>
      )}
      <FilePreviewModal
        open={!!preview}
        onOpenChange={(o) => !o && setPreview(null)}
        url={preview?.url ?? null}
        title={preview?.title ?? 'File Preview'}
      />
    </div>
  )
}

const dayKey = (value: string | null) => (value ? format(new Date(value), 'yyyy-MM-dd') : '')

interface HospitalizationTabProps {
  residentId: string
}

/** The resident's complete hospitalization history, newest first, optionally narrowed to a date range. */
export const HospitalizationTab: React.FC<HospitalizationTabProps> = ({ residentId }) => {
  const query = useHospitalizationHistoryQuery(residentId)
  const [range, setRange] = useState<DateRange | undefined>(undefined)
  const [pickerOpen, setPickerOpen] = useState(false)

  const items = useMemo(() => {
    const all = query.data ?? []
    if (!range?.from) return all
    const from = format(range.from, 'yyyy-MM-dd')
    const to = format(range.to ?? range.from, 'yyyy-MM-dd')
    return all.filter((item) => {
      const day = dayKey(item.createdAt)
      return day >= from && day <= to
    })
  }, [query.data, range])

  const rangeLabel = range?.from
    ? `${format(range.from, 'dd MMM yyyy')} - ${format(range.to ?? range.from, 'dd MMM yyyy')}`
    : 'All dates'

  if (query.isLoading) return <ClinicalLoadingState label="Loading hospitalization history…" />
  if (query.isError) return <ClinicalErrorBanner message="Failed to load the hospitalization history." />

  if ((query.data ?? []).length === 0) {
    return (
      <ClinicalEmptyState
        icon={Hospital}
        title="No hospitalizations"
        description="Hospitalization requests and stays will appear here."
      />
    )
  }

  return (
    <div className="space-y-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 pb-4 dark:border-gray-800">
        <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">Hospitalization History</h2>
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger render={<Button type="button" variant="outline" size="sm" className="gap-2 rounded-full" />}>
            <CalendarDays className="h-4 w-4 text-teal-600" />
            <span className="text-xs font-semibold">{rangeLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-0">
            <Calendar mode="range" selected={range} onSelect={setRange} numberOfMonths={1} />
          </PopoverContent>
        </Popover>
        {range?.from && (
          <Button type="button" variant="ghost" size="sm" className="gap-1 text-xs" onClick={() => setRange(undefined)}>
            <X className="h-3.5 w-3.5" />
            Clear
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">No hospitalizations in this date range.</p>
      ) : (
        items.map((item, index) => (
          <HospitalizationItem key={item.id} item={item} defaultOpen={index === 0} residentId={residentId} />
        ))
      )}
    </div>
  )
}
