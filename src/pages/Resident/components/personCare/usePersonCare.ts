import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  useActiveHospitalizationQuery,
  useCancelHospitalizationRequestMutation,
} from '@/hooks/react-query/hospitalization'
import { useResidentByIdQuery } from '@/hooks/react-query/resident'
import { useResidentInOutQuery } from '@/hooks/react-query/residentInOut'
import { useServicePausesQuery } from '@/hooks/react-query/servicePause'
import { parseClinicalSubject, personNoun } from '@/lib/clinicalSubject'
import type { ResidentItem } from '@/lib/types'

interface UsePersonCareParams {
  /** The resident, or `<residentId>:<familyMemberId>`. */
  subjectId: string
  /** The household as first loaded; null while loading. */
  resident: ResidentItem | null
  resides: boolean
  canView: boolean
  canManage: boolean
  /** The resident's detail page, which the note and return pages sit under. */
  residentUrl: string
}

/** Hospitalization, pausing and in/out for one person of a household: the resident or a family member. */
export function usePersonCare({ subjectId, resident, resides, canView, canManage, residentUrl }: UsePersonCareParams) {
  const navigate = useNavigate()
  const location = useLocation()
  const { residentId, familyMemberId } = parseClinicalSubject(subjectId)

  const activeHospitalization = useActiveHospitalizationQuery(subjectId, resides && canView).data ?? null
  const refreshed = useResidentByIdQuery(residentId || undefined, !!resident)
  const cancelHospitalization = useCancelHospitalizationRequestMutation(subjectId)
  const canPauseServices = canManage && resides
  const pausedServices = useServicePausesQuery(subjectId, canPauseServices).data ?? []
  const exit = useResidentInOutQuery(subjectId, canPauseServices).data?.current ?? null

  const flagOf = (household: ResidentItem | null | undefined) =>
    familyMemberId
      ? household?.familyMembers?.find((fm) => fm.id === familyMemberId)?.isHospitalized
      : household?.isHospitalized
  // The refetched flag wins, so it updates right after a submit / return without reloading the page.
  const isHospitalized = flagOf(refreshed.data) ?? flagOf(resident) ?? false

  const canRequestHospitalization = canManage && resides && !isHospitalized && !activeHospitalization
  const canMarkReturned = canManage && isHospitalized

  const [isHospitalizationModalOpen, setIsHospitalizationModalOpen] = useState(false)
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false)
  // Set when arriving from the "Hospitalized" popup's Pause Services button.
  const openPauseOnArrival = !!(location.state as { openPauseServices?: boolean } | null)?.openPauseServices
  const [isPauseModalOpen, setIsPauseModalOpen] = useState(openPauseOnArrival)
  const setPauseModalOpen = (open: boolean) => {
    setIsPauseModalOpen(open)
    // Forget the request once closed, so a page reload doesn't reopen the popup.
    if (!open && openPauseOnArrival) navigate(location.pathname + location.search, { replace: true, state: null })
  }

  const pageUrl = (page: string, params: Record<string, string> = {}) => {
    const search = new URLSearchParams({ ...params, ...(familyMemberId ? { familyMemberId } : {}) }).toString()
    return `${residentUrl}/${page}${search ? `?${search}` : ''}`
  }

  return {
    subjectId,
    noun: personNoun(subjectId),
    resides,
    canManage,
    canPauseServices,
    canRequestHospitalization,
    canMarkReturned,
    /** Whether the More menu has anything in it. */
    hasMenu: canRequestHospitalization || canMarkReturned || canPauseServices,
    isHospitalized,
    activeHospitalization,
    pausedServices,
    exit,
    cancelHospitalization,
    isHospitalizationModalOpen,
    setIsHospitalizationModalOpen,
    isCancelConfirmOpen,
    setIsCancelConfirmOpen,
    isPauseModalOpen,
    setPauseModalOpen,
    openReturn: () => navigate(pageUrl('hospitalization-return')),
    openNote: (requestId: string) => navigate(pageUrl('hospitalization-note', { requestId })),
  }
}

export type PersonCare = ReturnType<typeof usePersonCare>
