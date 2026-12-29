import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type { IncidentType } from '@/lib/constants/incident'
import type {
  CreateIncidentSopStepsRequest,
  IncidentSopStepDefinition,
  ReorderIncidentSopStepsRequest,
  UpdateIncidentSopStepRequest,
} from '@/lib/types/incidentSopStep'

export const getIncidentSopStepsAPI = async (incidentType?: IncidentType): Promise<IncidentSopStepDefinition[]> => {
  const response = await api.get(API_ENDPOINTS.incidentSopSteps.list, {
    params: incidentType ? { incidentType } : {},
  })
  const payload = response.data?.data ?? response.data
  return Array.isArray(payload) ? payload : []
}

export const createIncidentSopStepsAPI = async (
  payload: CreateIncidentSopStepsRequest,
): Promise<IncidentSopStepDefinition[]> => {
  const response = await api.post(API_ENDPOINTS.incidentSopSteps.create, payload)
  return response.data?.data ?? []
}

export const updateIncidentSopStepAPI = async (
  id: string,
  payload: UpdateIncidentSopStepRequest,
): Promise<IncidentSopStepDefinition> => {
  const response = await api.put(API_ENDPOINTS.incidentSopSteps.update(id), payload)
  return response.data?.data ?? response.data
}

export const reorderIncidentSopStepsAPI = async (
  payload: ReorderIncidentSopStepsRequest,
): Promise<IncidentSopStepDefinition[]> => {
  const response = await api.put(API_ENDPOINTS.incidentSopSteps.reorder, payload)
  return response.data?.data ?? []
}

export const deleteIncidentSopStepAPI = async (id: string): Promise<void> => {
  await api.delete(API_ENDPOINTS.incidentSopSteps.delete(id))
}
