import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'
import type { HandoffNote, HandoffNotesParams, HandoffNotesResponse } from '@/lib/types/handoffNote'

const files = (value: unknown) => (Array.isArray(value) ? value : [])

/** GET /residents/:residentId/handoff-notes (read only). */
export const getResidentHandoffNotesAPI = async (
  subjectId: string,
  params: HandoffNotesParams = {},
): Promise<HandoffNotesResponse> => {
  const response = await api.get(API_ENDPOINTS.resident.handoffNotes(subjectId), {
    params: { page: params.page ?? 1, limit: params.limit ?? 10, ...(params.date ? { date: params.date } : {}) },
  })
  const data = response.data?.data ?? {}
  const notes: HandoffNote[] = Array.isArray(data.notes) ? data.notes : []
  return {
    notes: notes.map((n) => ({ ...n, photos: files(n.photos), voiceNotes: files(n.voiceNotes) })),
    pagination: data.pagination ?? { page: 1, limit: 10, total: 0, totalPages: 0 },
  }
}
