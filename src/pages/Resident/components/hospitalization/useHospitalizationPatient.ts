import { useParams, useSearchParams } from 'react-router-dom'
import { useResidentByIdQuery } from '@/hooks/react-query/resident'
import { clinicalSubjectId, parseClinicalSubject, personNoun } from '@/lib/clinicalSubject'
import type { ResidentItem } from '@/lib/types'

/** The page of a resident, or of a family member of their household. */
export const personDetailsUrl = (subjectId: string) => {
  const { residentId, familyMemberId } = parseClinicalSubject(subjectId)
  return `/admin/residents/details/${residentId}${familyMemberId ? `/member/${familyMemberId}` : ''}`
}

/** The household with the family member's own personal details in place of the resident's. */
function patientOf(household: ResidentItem | undefined, familyMemberId: string | null): ResidentItem | undefined {
  if (!household || !familyMemberId) return household
  const member = household.familyMembers?.find((fm) => fm.id === familyMemberId)
  if (!member) return undefined
  return {
    ...household,
    firstName: member.firstName,
    lastName: member.lastName ?? undefined,
    gender: member.gender ?? undefined,
    dob: member.dob ?? undefined,
    bloodGroup: member.bloodGroup ?? undefined,
    phone: member.phone ?? undefined,
    isHospitalized: member.isHospitalized ?? false,
  } as ResidentItem
}

/** Who a hospitalization page is about: `/details/:id/...`, plus `?familyMemberId=` for a family member. */
export function useHospitalizationPatient() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const familyMemberId = searchParams.get('familyMemberId')
  const query = useResidentByIdQuery(id)
  const subjectId = id ? clinicalSubjectId(id, familyMemberId) : undefined
  return {
    subjectId,
    patient: patientOf(query.data, familyMemberId),
    isLoading: query.isLoading,
    noun: personNoun(subjectId ?? ''),
    detailsUrl: subjectId ? personDetailsUrl(subjectId) : '/admin/residents',
  }
}
