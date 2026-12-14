import type { HospitalizationRequest, HospitalizationTimeRange } from '@/lib/types/hospitalization'
import type {
  ResidentAllergyItem,
  ResidentDoctorNote,
  ResidentIncidentItem,
  ResidentLabReportItem,
  ResidentMedicationItem,
  ResidentVitalItem,
} from '@/lib/types/resident'

export const TIME_RANGE_OPTIONS: { value: HospitalizationTimeRange; label: string; days: number }[] = [
  { value: '3d', label: 'Past 3 Days', days: 3 },
  { value: '7d', label: 'Past 7 Days', days: 7 },
  { value: '15d', label: 'Past 15 Days', days: 15 },
  { value: '1m', label: 'Past 1 Month', days: 30 },
]

export const timeRangeLabel = (range: HospitalizationTimeRange): string =>
  TIME_RANGE_OPTIONS.find((o) => o.value === range)?.label ?? 'Past 7 Days'

/** Start of the selected range, as a timestamp. */
export const timeRangeCutoff = (range: HospitalizationTimeRange): number => {
  const days = TIME_RANGE_OPTIONS.find((o) => o.value === range)?.days ?? 7
  return Date.now() - days * 24 * 60 * 60 * 1000
}

export type IncludeKey =
  | 'includeVitals'
  | 'includeMedications'
  | 'includeDoctorNotes'
  | 'includeCriticalInfo'
  | 'includeLastHospitalization'
  | 'includeMedicalReports'

export const INCLUDE_KEYS: IncludeKey[] = [
  'includeVitals',
  'includeMedications',
  'includeDoctorNotes',
  'includeCriticalInfo',
  'includeLastHospitalization',
  'includeMedicalReports',
]

export interface HospitalizationNoteForm {
  reasonForHospitalization: string
  doctorSuggestedHospital: string
  initiatingPhysicianName: string
  hospitalName: string
  hospitalContact: string
  hospitalAddress: string
  hospitalEmail: string
  hospitalWebsite: string
  emergencyHotline: string
  ambulanceDirectLine: string
  ambulanceMobile: string
  ambulanceDriverName: string
  ambulanceDriverPhone: string
  ambulancePickupAddress: string
  ambulanceNotes: string
  additionalNotes: string
  timeRange: HospitalizationTimeRange
  assignedCaregiverUserIds: string[]
  includeVitals: boolean
  includeMedications: boolean
  includeDoctorNotes: boolean
  includeCriticalInfo: boolean
  includeLastHospitalization: boolean
  includeMedicalReports: boolean
}

export const formFromRequest = (request: HospitalizationRequest, defaultDoctor: string): HospitalizationNoteForm => ({
  reasonForHospitalization: request.reasonForHospitalization ?? '',
  doctorSuggestedHospital: request.doctorSuggestedHospital ?? '',
  initiatingPhysicianName: request.initiatingPhysicianName ?? defaultDoctor,
  hospitalName: request.hospitalName ?? '',
  hospitalContact: request.hospitalContact ?? '',
  hospitalAddress: request.hospitalAddress ?? '',
  hospitalEmail: request.hospitalEmail ?? '',
  hospitalWebsite: request.hospitalWebsite ?? '',
  emergencyHotline: request.emergencyHotline ?? '',
  ambulanceDirectLine: request.ambulanceDirectLine ?? '',
  ambulanceMobile: request.ambulanceMobile ?? '',
  ambulanceDriverName: request.ambulanceDriverName ?? '',
  ambulanceDriverPhone: request.ambulanceDriverPhone ?? '',
  ambulancePickupAddress: request.ambulancePickupAddress ?? '',
  ambulanceNotes: request.ambulanceNotes ?? '',
  additionalNotes: request.additionalNotes ?? '',
  timeRange: request.timeRange,
  assignedCaregiverUserIds: request.assignedCaregiverUserIds ?? [],
  includeVitals: request.includeVitals,
  includeMedications: request.includeMedications,
  includeDoctorNotes: request.includeDoctorNotes,
  includeCriticalInfo: request.includeCriticalInfo,
  includeLastHospitalization: request.includeLastHospitalization,
  includeMedicalReports: request.includeMedicalReports,
})

/** Multipart body for the save-note endpoint: every field as text, plus new documents and removed ids. */
export const buildNoteFormData = (
  form: HospitalizationNoteForm,
  newFiles: File[],
  removedDocumentIds: string[],
): FormData => {
  const data = new FormData()
  for (const [key, value] of Object.entries(form)) {
    // Arrays go as comma-separated text; an empty list clears the saved caregivers.
    data.append(key, Array.isArray(value) ? value.join(',') : typeof value === 'boolean' ? String(value) : value)
  }
  for (const file of newFiles) data.append('documents', file)
  if (removedDocumentIds.length > 0) data.append('removeDocumentIds', removedDocumentIds.join(','))
  return data
}

const inRange = (value: string | null | undefined, cutoff: number) => !!value && new Date(value).getTime() >= cutoff

export interface HospitalizationPreviewData {
  vitals: ResidentVitalItem[]
  medications: ResidentMedicationItem[]
  doctorNotes: ResidentDoctorNote[]
  allergies: ResidentAllergyItem[]
  incidents: ResidentIncidentItem[]
  labReports: ResidentLabReportItem[]
  lastHospitalization: HospitalizationRequest | null
}

/** Records of the selected time range, used for both the counts and the preview. */
export const filterByRange = (data: HospitalizationPreviewData, range: HospitalizationTimeRange) => {
  const cutoff = timeRangeCutoff(range)
  return {
    vitals: data.vitals.filter((v) => inRange(v.recordedAt, cutoff)),
    // Still running, or ended within the range.
    medications: data.medications.filter((m) => m.isUntilDischarge || !m.endDate || inRange(m.endDate, cutoff)),
    doctorNotes: data.doctorNotes.filter((n) => inRange(n.completedAt, cutoff)),
    labReports: data.labReports.filter((r) => inRange(r.reportDate, cutoff)),
  }
}

export const PHONE_MAX_LENGTH = 10

/** Keeps letters and spaces only, for name fields. */
export const onlyLetters = (value: string): string => value.replace(/[^\p{L} ]/gu, '')

/** Keeps digits only, up to 10, for phone number fields. */
export const onlyDigits = (value: string): string => value.replace(/\D/g, '').slice(0, PHONE_MAX_LENGTH)
