export interface HandoffFile {
  id: string
  url: string
  name?: string
  contentType?: string
}

/** A nurse's handoff note for the next shift (written from the staff app). */
export interface HandoffNote {
  id: string
  note: string
  photos: HandoffFile[]
  voiceNotes: HandoffFile[]
  shiftName: string | null
  shiftDate: string
  /** Null when written outside a shift. */
  shiftStartAt: string | null
  shiftEndAt: string | null
  editableUntil: string
  authorId: string
  authorName: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface HandoffNotesResponse {
  notes: HandoffNote[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
}

export interface HandoffNotesParams {
  /** YYYY-MM-DD: only notes written that day. */
  date?: string
  page?: number
  limit?: number
}
