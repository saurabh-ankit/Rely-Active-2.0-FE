import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  addTaskAssignmentsAPI,
  createTaskChecklistAPI,
  deleteTaskChecklistAPI,
  exportTaskDashboardAPI,
  getDepartmentTaskDashboardAPI,
  getSuperAdminTaskDashboardAPI,
  getTaskAllocationAPI,
  getTaskChecklistAPI,
  getTaskChecklistsAPI,
  getTaskHandoffCandidatesAPI,
  getTaskOccurrenceAPI,
  getTaskOccurrencesAPI,
  getMyUpcomingTasksAPI,
  getUpcomingTasksAPI,
  getTaskScopeAPI,
  handOffTaskOccurrenceAPI,
  removeTaskAssignmentAPI,
  reopenTaskOccurrenceAPI,
  reviewTaskItemAPI,
  setTaskChecklistStatusAPI,
  startTaskOccurrenceAPI,
  submitTaskOccurrenceAPI,
  updateTaskChecklistAPI,
} from '@/lib/services/taskChecklistService'
import { useLocationStore } from '@/lib/stores/locationStore'
import type {
  TaskAssignmentInput,
  TaskChecklistInput,
  TaskChecklistQueryParams,
  TaskChecklistStatus,
  TaskAllocationParams,
  TaskDashboardParams,
  TaskOccurrenceQueryParams,
  TaskSubmission,
} from '@/lib/types/taskChecklist'

type ApiError = { response?: { data?: { message?: string } }; message?: string }

const errorMessage = (error: ApiError, fallback: string) => error?.response?.data?.message || error.message || fallback

const useLocationId = () => useLocationStore((s) => s.selectedLocationId)

export const TASK_CHECKLIST_KEYS = {
  all: ['task-checklist'] as const,
  checklists: 'task-checklist-checklists',
  occurrences: 'task-checklist-occurrences',
  dashboard: 'task-checklist-dashboard',
} as const

/** Anything that changes a checklist or a task can change the lists and the dashboards. */
const useInvalidateAll = () => {
  const queryClient = useQueryClient()
  return () =>
    Promise.all(
      [TASK_CHECKLIST_KEYS.checklists, TASK_CHECKLIST_KEYS.occurrences, TASK_CHECKLIST_KEYS.dashboard].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    )
}

// ── Checklists ────────────────────────────────────────────────────────────────

export const useTaskChecklistsQuery = (params: TaskChecklistQueryParams = {}, enabled = true) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.checklists, locationId, params],
    queryFn: () => getTaskChecklistsAPI(locationId!, params),
    enabled: !!locationId && enabled,
    placeholderData: keepPreviousData,
  })
}

export const useTaskChecklistQuery = (id?: string) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.checklists, locationId, 'one', id],
    queryFn: () => getTaskChecklistAPI(locationId!, id!),
    enabled: !!locationId && !!id,
  })
}

export const useCreateTaskChecklistMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (input: TaskChecklistInput) => createTaskChecklistAPI(locationId!, input),
    onSuccess: (created) => {
      toast.success(created.length > 1 ? `Checklist created at ${created.length} properties` : 'Checklist created')
      return invalidate()
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not create the checklist')),
  })
}

export const useUpdateTaskChecklistMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Parameters<typeof updateTaskChecklistAPI>[2] }) =>
      updateTaskChecklistAPI(locationId!, id, input),
    onSuccess: () => {
      toast.success('Checklist updated')
      return invalidate()
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not update the checklist')),
  })
}

export const useSetTaskChecklistStatusMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskChecklistStatus }) =>
      setTaskChecklistStatusAPI(locationId!, id, status),
    onSuccess: () => invalidate(),
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not change the status')),
  })
}

export const useDeleteTaskChecklistMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (id: string) => deleteTaskChecklistAPI(locationId!, id),
    onSuccess: () => {
      toast.success('Checklist deleted')
      return invalidate()
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not delete the checklist')),
  })
}

export const useAddTaskAssignmentsMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, assignments }: { id: string; assignments: TaskAssignmentInput[] }) =>
      addTaskAssignmentsAPI(locationId!, id, assignments),
    onSuccess: () => {
      toast.success('Checklist assigned')
      return invalidate()
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not assign the checklist')),
  })
}

export const useRemoveTaskAssignmentMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (assignmentId: string) => removeTaskAssignmentAPI(locationId!, assignmentId),
    onSuccess: () => {
      toast.success('Assignment removed')
      return invalidate()
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not remove the assignment')),
  })
}

// ── Tasks ─────────────────────────────────────────────────────────────────────

export const useTaskOccurrencesQuery = (params: TaskOccurrenceQueryParams = {}, enabled = true) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.occurrences, locationId, params],
    queryFn: () => getTaskOccurrencesAPI(locationId!, params),
    enabled: !!locationId && enabled,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  })
}

export const useMyUpcomingTasksQuery = (date: string, enabled = true) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.occurrences, locationId, 'my-upcoming', date],
    queryFn: () => getMyUpcomingTasksAPI(locationId!, { date }),
    enabled: !!locationId && enabled,
  })
}

export const useUpcomingTasksQuery = (params: { date: string; departmentId?: string }, enabled = true) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.occurrences, locationId, 'upcoming', params],
    queryFn: () => getUpcomingTasksAPI(locationId!, params),
    enabled: !!locationId && enabled,
  })
}

export const useTaskOccurrenceQuery = (id?: string | null) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.occurrences, locationId, 'one', id],
    queryFn: () => getTaskOccurrenceAPI(locationId!, id!),
    enabled: !!locationId && !!id,
  })
}

export const useStartTaskOccurrenceMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (id: string) => startTaskOccurrenceAPI(locationId!, id),
    onSuccess: () => invalidate(),
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not start the task')),
  })
}

export const useSubmitTaskOccurrenceMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, submission, finalize }: { id: string; submission: TaskSubmission; finalize: boolean }) =>
      submitTaskOccurrenceAPI(locationId!, id, submission, finalize),
    onSuccess: (_data, vars) => {
      toast.success(vars.finalize ? 'Task completed' : 'Progress saved')
      return invalidate()
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not save the task')),
  })
}

export const useReopenTaskOccurrenceMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) => reopenTaskOccurrenceAPI(locationId!, id, note),
    onSuccess: () => {
      toast.success('Task reopened')
      return invalidate()
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not reopen the task')),
  })
}

export const useReviewTaskItemMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({
      id,
      itemId,
      ...input
    }: {
      id: string
      itemId: string
      decision: 'APPROVE' | 'REJECT'
      reason?: string
    }) => reviewTaskItemAPI(locationId!, id, itemId, input),
    onSuccess: (_data, { decision }) => {
      toast.success(decision === 'APPROVE' ? 'Item approved' : 'Item rejected')
      return invalidate()
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not save the review')),
  })
}

export const useTaskHandoffCandidatesQuery = (id: string | null, enabled: boolean) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.occurrences, locationId, 'handoff-candidates', id],
    queryFn: () => getTaskHandoffCandidatesAPI(locationId!, id!),
    enabled: !!locationId && !!id && enabled,
  })
}

export const useHandOffTaskMutation = () => {
  const locationId = useLocationId()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; userIds?: string[]; userId?: null; note?: string }) =>
      handOffTaskOccurrenceAPI(locationId!, id, input),
    onSuccess: (_data, vars) => {
      toast.success(vars.userIds ? 'Task handed off' : 'Task taken back')
      return invalidate()
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not hand off the task')),
  })
}

// ── Dashboards ────────────────────────────────────────────────────────────────

export const useTaskDashboardQuery = (kind: 'super-admin' | 'department', params: TaskDashboardParams = {}) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.dashboard, kind, locationId, params],
    queryFn: () =>
      kind === 'super-admin'
        ? getSuperAdminTaskDashboardAPI(locationId!, params)
        : getDepartmentTaskDashboardAPI(locationId!, params),
    enabled: !!locationId,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  })
}

export const useExportTaskDashboardMutation = () => {
  const locationId = useLocationId()
  return useMutation({
    mutationFn: async (params: TaskDashboardParams) => {
      const blob = await exportTaskDashboardAPI(locationId!, params)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `task-checklist-report-${new Date().toISOString().slice(0, 10)}.xlsx`
      link.click()
      URL.revokeObjectURL(link.href)
    },
    onError: (error: ApiError) => toast.error(errorMessage(error, 'Could not export the report')),
  })
}

export const useTaskAllocationQuery = (kind: 'super-admin' | 'department', params: TaskAllocationParams = {}) => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.dashboard, 'allocation', kind, locationId, params],
    queryFn: () => getTaskAllocationAPI(kind, locationId!, params),
    enabled: !!locationId,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  })
}

/** The departments the signed-in person can create and manage checklists for. */
export const useTaskScopeQuery = () => {
  const locationId = useLocationId()
  return useQuery({
    queryKey: [TASK_CHECKLIST_KEYS.checklists, 'scope', locationId],
    queryFn: () => getTaskScopeAPI(locationId!),
    enabled: !!locationId,
    staleTime: 5 * 60_000,
  })
}
