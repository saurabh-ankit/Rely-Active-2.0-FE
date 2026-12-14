export type HospitalizationStatus =
  'pending_doctor_review' | 'hospitalization_pending' | 'note_created' | 'hospitalised' | 'returned'

export type HospitalizationTimeRange = '3d' | '7d' | '15d' | '1m'

export interface HospitalizationDocument {
  id: string
  url: string
  name: string
  contentType: string
  size: number
}

export interface HospitalizationRequest {
  id: string
  residentId: string
  locationId: string
  status: HospitalizationStatus
  isDoctorApprovalNeeded: boolean
  reasonForHospitalization: string | null
  doctorSuggestedHospital: string | null
  internalNotes: string | null
  initiatingPhysicianName: string | null
  hospitalName: string | null
  hospitalContact: string | null
  hospitalAddress: string | null
  hospitalEmail: string | null
  hospitalWebsite: string | null
  emergencyHotline: string | null
  ambulanceDirectLine: string | null
  ambulanceMobile: string | null
  ambulanceDriverName: string | null
  ambulanceDriverPhone: string | null
  ambulancePickupAddress: string | null
  ambulanceNotes: string | null
  timeRange: HospitalizationTimeRange
  includeVitals: boolean
  includeMedications: boolean
  includeDoctorNotes: boolean
  includeCriticalInfo: boolean
  includeLastHospitalization: boolean
  includeMedicalReports: boolean
  assignedCaregiverUserIds: string[]
  caregivers: { userId: string; name: string | null }[]
  additionalNotes: string | null
  documents: HospitalizationDocument[]
  /** The generated hospitalization note (PDF), saved when the note is submitted. */
  pdfUrl: string | null
  dischargeDate: string | null
  dischargeTime: string | null
  dischargeDisposition: string | null
  dischargeCondition: string | null
  followUpDoctor: string | null
  followUpDate: string | null
  dischargingPhysicianName: string | null
  dischargingPhysicianSignatureDate: string | null
  dischargeNotes: string | null
  primaryDiagnosis: string | null
  secondaryDiagnoses: string | null
  proceduresPerformed: string | null
  dischargeMedications: string | null
  medicationChanges: string | null
  followUpInstructions: string | null
  activityRestrictions: string | null
  dietInstructions: string | null
  hospitalCourseSummary: string | null
  patientEducationProvided: string | null
  warningSignsToWatchFor: string | null
  dischargeDocuments: HospitalizationDocument[]
  submittedAt: string | null
  returnedAt: string | null
  initiatedByName: string | null
  acknowledgedByName: string | null
  acknowledgedAt: string | null
  createdAt: string | null
}

export interface CreateHospitalizationRequestPayload {
  isDoctorApprovalNeeded: boolean
  reasonForHospitalization?: string
  doctorSuggestedHospital?: string
  internalNotes?: string
}

export interface HospitalizationApiResponse<T> {
  success: boolean
  message?: string
  data: T
}
