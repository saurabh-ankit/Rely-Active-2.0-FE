import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createIncidentSopStepsAPI,
  deleteIncidentSopStepAPI,
  getIncidentSopStepsAPI,
  reorderIncidentSopStepsAPI,
  updateIncidentSopStepAPI,
} from '@/lib/services/incidentSopStepService'
import type {
  CreateIncidentSopStepsRequest,
  IncidentSopStepDefinition,
  ReorderIncidentSopStepsRequest,
  UpdateIncidentSopStepRequest,
} from '@/lib/types/incidentSopStep'

/** Every incident type's SOP steps, in order (Global Settings → Incident SOP Management). */
export const INCIDENT_SOP_STEPS_KEY = ['incident-sop-steps'] as const

export const useIncidentSopStepsQuery = () =>
  useQuery<IncidentSopStepDefinition[]>({
    queryKey: INCIDENT_SOP_STEPS_KEY,
    queryFn: () => getIncidentSopStepsAPI(),
  })

const useInvalidateSopSteps = () => {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: INCIDENT_SOP_STEPS_KEY })
}

export const useCreateIncidentSopStepsMutation = () => {
  const invalidate = useInvalidateSopSteps()
  return useMutation({
    mutationFn: (payload: CreateIncidentSopStepsRequest) => createIncidentSopStepsAPI(payload),
    onSuccess: invalidate,
  })
}

export const useUpdateIncidentSopStepMutation = () => {
  const invalidate = useInvalidateSopSteps()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateIncidentSopStepRequest }) =>
      updateIncidentSopStepAPI(id, payload),
    onSuccess: invalidate,
  })
}

export const useDeleteIncidentSopStepMutation = () => {
  const invalidate = useInvalidateSopSteps()
  return useMutation({
    mutationFn: (id: string) => deleteIncidentSopStepAPI(id),
    onSuccess: invalidate,
  })
}

/** Saves a new step order; the list moves at once and rolls back if the save fails. */
export const useReorderIncidentSopStepsMutation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ReorderIncidentSopStepsRequest) => reorderIncidentSopStepsAPI(payload),
    onMutate: async ({ incidentType, stepIds }) => {
      await queryClient.cancelQueries({ queryKey: INCIDENT_SOP_STEPS_KEY })
      const previous = queryClient.getQueryData<IncidentSopStepDefinition[]>(INCIDENT_SOP_STEPS_KEY)
      if (previous) {
        const order = new Map(stepIds.map((id, index) => [id, index + 1]))
        queryClient.setQueryData<IncidentSopStepDefinition[]>(
          INCIDENT_SOP_STEPS_KEY,
          previous.map((step) =>
            step.incidentType === incidentType && order.has(step.id)
              ? { ...step, sortOrder: order.get(step.id)! }
              : step,
          ),
        )
      }
      return { previous }
    },
    onError: (_error, _payload, context) => {
      if (context?.previous) queryClient.setQueryData(INCIDENT_SOP_STEPS_KEY, context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: INCIDENT_SOP_STEPS_KEY }),
  })
}
