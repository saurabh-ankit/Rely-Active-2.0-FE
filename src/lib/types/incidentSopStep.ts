import type { IncidentType } from '@/lib/constants/incident'

/** One step of an incident type's Standard Operating Procedure (Global Settings). */
export interface IncidentSopStepDefinition {
  id: string
  incidentType: IncidentType
  stepKey: string
  title: string
  isMandatory: boolean
  sortOrder: number
  createdAt: string | null
  updatedAt: string | null
}

export interface CreateIncidentSopStepsRequest {
  incidentType: IncidentType
  steps: { title: string; isMandatory: boolean }[]
}

export interface UpdateIncidentSopStepRequest {
  title?: string
  isMandatory?: boolean
}

export interface ReorderIncidentSopStepsRequest {
  incidentType: IncidentType
  stepIds: string[]
}
