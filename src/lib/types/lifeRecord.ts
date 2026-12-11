export type LifeRecordStatus = 'DEATH_INITIATED' | 'DEATH_RECORDED' | 'MCCD_COMPLETED' | 'REJECTED'

export interface MccdDocumentFields {
  patientName: string
  placeOfDeath: string
  dateOfDeath: string
  timeOfDeath: string
  patientAddress: string
  primaryCauseOfDeath: string
  secondaryCauseOfDeath: string
  ancillaryCauseOfDeath: string
  certificateNumber: string
  certificateIssuedBy: string
}

export type MccdDocument = { [Key in keyof MccdDocumentFields]: string | null } & {
  certificateFile: { url: string; name: string } | null
  savedAt: string | null
}

export interface LifeRecord {
  id: string
  residentId: string
  familyMemberId: string | null
  status: LifeRecordStatus
  incidentAt: string
  initiatedByName: string | null
  initiatedAt: string
  confirmedDeathAt: string | null
  confirmedByName: string | null
  confirmedAt: string | null
  rejectedByName: string | null
  rejectedAt: string | null
  stoppedServices: Array<{ serviceType: string; label: string }>
  /** Set once the death certificate details are saved. */
  document: MccdDocument | null
  /** What the form starts with, while no document is saved yet. */
  documentDefaults: Partial<MccdDocumentFields> | null
}

/** A date (YYYY-MM-DD) and time (HH:mm), read by the server as Indian time. */
export interface InitiateMccdPayload {
  date: string
  time: string
}

/** What the MCCD upload for a death in hospital starts with. */
export interface HospitalDeathDefaults {
  patientName: string
  patientAddress: string
  /** The hospital's name; empty when none was recorded. */
  placeOfDeath: string
  admittedOn: string | null
}
