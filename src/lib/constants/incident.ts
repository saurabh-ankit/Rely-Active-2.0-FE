// Mirrors the BE incident enums (src/enums/incident.enum.ts).
export const IncidentType = {
  FALL_INJURY: 'fall_injury',
  SKIN_WOUND: 'skin_wound',
  BEHAVIOR: 'behavior',
  ENV_TEMP: 'env_temp',
  BATHROOM: 'bathroom',
  REFUSAL: 'refusal',
  OTHER: 'other',
} as const
export type IncidentType = (typeof IncidentType)[keyof typeof IncidentType]

export const IncidentSeverity = {
  LOW: 'low',
  MODERATE: 'moderate',
  HIGH: 'high',
  CRITICAL: 'critical',
} as const
export type IncidentSeverity = (typeof IncidentSeverity)[keyof typeof IncidentSeverity]

export const INCIDENT_TYPE_OPTIONS: { value: IncidentType; label: string }[] = [
  { value: IncidentType.FALL_INJURY, label: 'Fall/Injury' },
  { value: IncidentType.SKIN_WOUND, label: 'Skin/Wound' },
  { value: IncidentType.BEHAVIOR, label: 'Behavior' },
  { value: IncidentType.ENV_TEMP, label: 'Env/Temp' },
  { value: IncidentType.BATHROOM, label: 'Bathroom' },
  { value: IncidentType.REFUSAL, label: 'Refusal' },
  { value: IncidentType.OTHER, label: 'Other' },
]

/** Incident type names used on the Incident SOP Management settings page. */
export const INCIDENT_SOP_CATEGORY_OPTIONS: { value: IncidentType; label: string }[] = [
  { value: IncidentType.FALL_INJURY, label: 'Fall / Injury' },
  { value: IncidentType.SKIN_WOUND, label: 'Skin / Wound' },
  { value: IncidentType.BEHAVIOR, label: 'Behavioral Incident' },
  { value: IncidentType.ENV_TEMP, label: 'Environmental / Temp' },
  { value: IncidentType.BATHROOM, label: 'Bathroom / Transfer' },
  { value: IncidentType.REFUSAL, label: 'Care / Medication Refusal' },
  { value: IncidentType.OTHER, label: 'Other / Custom Incidents' },
]

export const INCIDENT_SEVERITY_OPTIONS: { value: IncidentSeverity; label: string; textClassName: string }[] = [
  { value: IncidentSeverity.LOW, label: 'Low', textClassName: 'text-emerald-600 dark:text-emerald-400' },
  { value: IncidentSeverity.MODERATE, label: 'Moderate', textClassName: 'text-amber-600 dark:text-amber-400' },
  { value: IncidentSeverity.HIGH, label: 'High', textClassName: 'text-orange-600 dark:text-orange-400' },
  { value: IncidentSeverity.CRITICAL, label: 'Critical', textClassName: 'text-red-600 dark:text-red-400' },
]
