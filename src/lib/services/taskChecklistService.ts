import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type {
  TaskAllocationPage,
  TaskAllocationParams,
  TaskAssignmentInput,
  TaskChecklist,
  TaskChecklistInput,
  TaskChecklistPage,
  TaskChecklistQueryParams,
  TaskChecklistStatus,
  TaskDashboard,
  TaskDashboardParams,
  TaskHandoffCandidate,
  TaskOccurrence,
  TaskOccurrencePage,
  TaskOccurrenceQueryParams,
  TaskScope,
  TaskSubmission,
  MyUpcomingTask,
  UpcomingTask,
} from '@/lib/types/taskChecklist'

type ApiResponse<T> = { success: boolean; message?: string; data: T }

const multipartConfig = { timeout: 120_000 }

const url = (template: string, locationId: string, params: Record<string, string> = {}) =>
  Object.entries(params).reduce(
    (acc, [key, value]) => acc.replace(`:${key}`, value),
    template.replace(':locationId', locationId),
  )

const ep = API_ENDPOINTS.taskChecklist

// ── Checklists ────────────────────────────────────────────────────────────────

export const getTaskChecklistsAPI = async (locationId: string, params: TaskChecklistQueryParams = {}) => {
  const response = await api.get<ApiResponse<TaskChecklistPage>>(url(ep.checklists, locationId), { params })
  return response.data.data
}

export const getTaskChecklistAPI = async (locationId: string, id: string) => {
  const response = await api.get<ApiResponse<TaskChecklist>>(url(ep.checklist, locationId, { id }))
  return response.data.data
}

/** One checklist per property when `locationIds` names several. */
export const createTaskChecklistAPI = async (locationId: string, input: TaskChecklistInput) => {
  const response = await api.post<ApiResponse<TaskChecklist[]>>(url(ep.checklists, locationId), input)
  return response.data.data
}

export const updateTaskChecklistAPI = async (
  locationId: string,
  id: string,
  input: Partial<Omit<TaskChecklistInput, 'assignments' | 'locationIds' | 'status'>>,
) => {
  const response = await api.put<ApiResponse<TaskChecklist>>(url(ep.checklist, locationId, { id }), input)
  return response.data.data
}

export const setTaskChecklistStatusAPI = async (locationId: string, id: string, status: TaskChecklistStatus) => {
  const response = await api.put<ApiResponse<TaskChecklist>>(url(ep.checklistStatus, locationId, { id }), { status })
  return response.data.data
}

export const deleteTaskChecklistAPI = async (locationId: string, id: string) => {
  await api.delete(url(ep.checklist, locationId, { id }))
}

export const addTaskAssignmentsAPI = async (locationId: string, id: string, assignments: TaskAssignmentInput[]) => {
  const response = await api.post<ApiResponse<TaskChecklist>>(url(ep.checklistAssignments, locationId, { id }), {
    assignments,
  })
  return response.data.data
}

export const removeTaskAssignmentAPI = async (locationId: string, assignmentId: string) => {
  await api.delete(url(ep.assignment, locationId, { assignmentId }))
}

// ── Tasks ─────────────────────────────────────────────────────────────────────

export const getTaskOccurrencesAPI = async (locationId: string, params: TaskOccurrenceQueryParams = {}) => {
  const { status, mine, ...rest } = params
  const response = await api.get<ApiResponse<TaskOccurrencePage>>(url(ep.occurrences, locationId), {
    params: {
      ...rest,
      ...(status?.length ? { status: status.join(',') } : {}),
      ...(mine !== undefined ? { mine: String(mine) } : {}),
    },
  })
  return response.data.data
}

export const getUpcomingTasksAPI = async (locationId: string, params: { date: string; departmentId?: string }) => {
  const response = await api.get<ApiResponse<UpcomingTask[]>>(url(ep.upcoming, locationId), { params })
  return response.data.data
}

/** My own tasks of a future day, worked out from the schedules. */
export const getMyUpcomingTasksAPI = async (locationId: string, params: { date: string }) => {
  const response = await api.get<ApiResponse<MyUpcomingTask[]>>(url(ep.myUpcoming, locationId), { params })
  return response.data.data
}

export const getTaskOccurrenceAPI = async (locationId: string, id: string) => {
  const response = await api.get<ApiResponse<TaskOccurrence>>(url(ep.occurrence, locationId, { id }))
  return response.data.data
}

export const startTaskOccurrenceAPI = async (locationId: string, id: string) => {
  const response = await api.post<ApiResponse<TaskOccurrence>>(url(ep.start, locationId, { id }))
  return response.data.data
}

/** The multipart body: item results as JSON, each item's new photos as `photos_<item id>`. */
export const toTaskSubmissionFormData = (submission: TaskSubmission): FormData => {
  const form = new FormData()
  form.append(
    'items',
    JSON.stringify(
      submission.items.map(({ photos: _photos, ...item }) => item), // eslint-disable-line @typescript-eslint/no-unused-vars
    ),
  )
  if (submission.remarks) form.append('remarks', submission.remarks)
  for (const item of submission.items) {
    for (const photo of item.photos ?? []) form.append(`photos_${item.id}`, photo)
  }
  return form
}

/** Saves progress (finalize = false) or finishes the task (true). */
export const submitTaskOccurrenceAPI = async (
  locationId: string,
  id: string,
  submission: TaskSubmission,
  finalize: boolean,
) => {
  const response = await api.post<ApiResponse<TaskOccurrence>>(
    url(finalize ? ep.complete : ep.progress, locationId, { id }),
    toTaskSubmissionFormData(submission),
    multipartConfig,
  )
  return response.data.data
}

export const reopenTaskOccurrenceAPI = async (locationId: string, id: string, note?: string) => {
  const response = await api.post<ApiResponse<TaskOccurrence>>(url(ep.reopen, locationId, { id }), { note })
  return response.data.data
}

export const reviewTaskItemAPI = async (
  locationId: string,
  id: string,
  itemId: string,
  input: { decision: 'APPROVE' | 'REJECT'; reason?: string },
) => {
  const response = await api.post<ApiResponse<TaskOccurrence>>(url(ep.reviewItem, locationId, { id, itemId }), input)
  return response.data.data
}

export const getTaskHandoffCandidatesAPI = async (locationId: string, id: string) => {
  const response = await api.get<ApiResponse<TaskHandoffCandidate[]>>(url(ep.handoffCandidates, locationId, { id }))
  return response.data.data
}

/** `userIds` hands the task to those people; `userId` null takes it back from whoever it was handed to. */
export const handOffTaskOccurrenceAPI = async (
  locationId: string,
  id: string,
  input: { userIds?: string[]; userId?: null; note?: string },
) => {
  const response = await api.post<ApiResponse<TaskOccurrence>>(url(ep.handoff, locationId, { id }), input)
  return response.data.data
}

// ── Dashboards ────────────────────────────────────────────────────────────────

export const getSuperAdminTaskDashboardAPI = async (locationId: string, params: TaskDashboardParams = {}) => {
  const response = await api.get<ApiResponse<TaskDashboard>>(url(ep.superAdminDashboard, locationId), { params })
  return response.data.data
}

export const getDepartmentTaskDashboardAPI = async (locationId: string, params: TaskDashboardParams = {}) => {
  const response = await api.get<ApiResponse<TaskDashboard>>(url(ep.departmentDashboard, locationId), { params })
  return response.data.data
}

export const exportTaskDashboardAPI = async (locationId: string, params: TaskDashboardParams = {}) => {
  const response = await api.get<Blob>(url(ep.dashboardExport, locationId), { params, responseType: 'blob' })
  return response.data
}

export const getTaskAllocationAPI = async (
  kind: 'super-admin' | 'department',
  locationId: string,
  params: TaskAllocationParams = {},
) => {
  const response = await api.get<ApiResponse<TaskAllocationPage>>(
    url(kind === 'super-admin' ? ep.superAdminAllocation : ep.departmentAllocation, locationId),
    { params },
  )
  return response.data.data
}

export const getTaskScopeAPI = async (locationId: string) => {
  const response = await api.get<ApiResponse<TaskScope>>(url(ep.scope, locationId))
  return response.data.data
}
