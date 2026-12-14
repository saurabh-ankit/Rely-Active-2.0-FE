/**
 * Clinical records (medications, vitals, care team, …) belong to one person: the resident, or one
 * family member of their household. A "clinical subject id" names that person in one string so the
 * existing `residentId`-shaped hooks, endpoints and React Query keys work unchanged:
 *
 *   resident        -> "<residentId>"
 *   family member   -> "<residentId>:<familyMemberId>"
 *
 * Endpoints split it back into `/residents/<residentId>/...?familyMemberId=<familyMemberId>`.
 * Because the id differs per person, cached data never leaks between a resident and their family.
 */
export type ClinicalSubjectId = string

export const clinicalSubjectId = (residentId: string, familyMemberId?: string | null): ClinicalSubjectId =>
  familyMemberId ? `${residentId}:${familyMemberId}` : residentId

export const parseClinicalSubject = (
  subjectId: ClinicalSubjectId,
): { residentId: string; familyMemberId: string | null } => {
  const [residentId, familyMemberId] = subjectId.split(':')
  return { residentId, familyMemberId: familyMemberId || null }
}

/** `/residents/<residentId><path>`, plus `?familyMemberId=` when the subject is a family member. */
export const clinicalResidentUrl = (baseUrl: string, subjectId: ClinicalSubjectId, path: string): string => {
  const { residentId, familyMemberId } = parseClinicalSubject(subjectId)
  const url = `${baseUrl}/residents/${residentId}${path}`
  return familyMemberId ? `${url}?familyMemberId=${encodeURIComponent(familyMemberId)}` : url
}

/** What to call this person on screen. */
export const personNoun = (subjectId: ClinicalSubjectId): 'resident' | 'family member' =>
  parseClinicalSubject(subjectId).familyMemberId ? 'family member' : 'resident'
