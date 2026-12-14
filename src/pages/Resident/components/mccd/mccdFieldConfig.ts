import type { MccdDocumentFields } from '@/lib/types/lifeRecord'

export const MAX_FILE_MB = 10

interface FieldConfig {
  key: keyof MccdDocumentFields
  label: string
  type?: 'date' | 'time' | 'textarea'
  placeholder?: string
  maxLength?: number
  wide?: boolean
  /** Filled from the resident's records and the doctor's confirmation; never editable. */
  autoFilled?: boolean
}

export const FIELDS: FieldConfig[] = [
  { key: 'patientName', autoFilled: true, label: 'Patient Name', maxLength: 255 },
  { key: 'placeOfDeath', autoFilled: true, label: 'Place of Death', maxLength: 255 },
  { key: 'dateOfDeath', autoFilled: true, label: 'Date of Death', type: 'date' },
  { key: 'timeOfDeath', autoFilled: true, label: 'Time of Death', type: 'time' },
  { key: 'patientAddress', autoFilled: true, label: 'Patient Address', type: 'textarea', maxLength: 2000, wide: true },
  {
    key: 'primaryCauseOfDeath',
    label: 'Primary Cause of Death',
    placeholder: 'e.g. Cardio-respiratory arrest',
    maxLength: 500,
  },
  {
    key: 'secondaryCauseOfDeath',
    label: 'Secondary Cause of Death',
    placeholder: 'e.g. Myocardial Infarction',
    maxLength: 500,
  },
  {
    key: 'ancillaryCauseOfDeath',
    label: 'Ancillary Cause of Death',
    placeholder: 'e.g. Type 2 Diabetes Mellitus',
    maxLength: 500,
  },
  {
    key: 'certificateNumber',
    label: 'Death Certificate Number',
    placeholder: 'e.g. MCCD/2026/089745',
    maxLength: 100,
  },
  {
    key: 'certificateIssuedBy',
    label: 'Death Certificate Issued By',
    placeholder: 'e.g. Dr. Jane Smith',
    maxLength: 255,
    wide: true,
  },
]
