import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  useActiveHospitalizationQuery,
  useCancelHospitalizationRequestMutation,
} from '@/hooks/react-query/hospitalization'
import { useLifeRecordQuery } from '@/hooks/react-query/lifeRecord'
import { MEDICAL_KEYS } from '@/hooks/react-query/medical'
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

/** MCCD, hospitalization, pausing and in/out for one person of a household: the resident or a family member. */
export function usePersonCare({ subjectId, resident, resides, canView, canManage, residentUrl }: UsePersonCareParams) {
  const navigate = useNavigate()
  const location = useLocation()
  const { residentId, familyMemberId } = parseClinicalSubject(subjectId)

  const activeHospitalization = useActiveHospitalizationQuery(subjectId, resides && canView).data ?? null
  const refreshed = useResidentByIdQuery(residentId || undefined, !!resident)
  const cancelHospitalization = useCancelHospitalizationRequestMutation(subjectId)
  const managesServices = canManage && resides
  const pausedServices = useServicePausesQuery(subjectId, managesServices).data ?? []
  const exit = useResidentInOutQuery(subjectId, managesServices).data?.current ?? null

  const flagOf = (household: ResidentItem | null | undefined) =>
    familyMemberId
      ? household?.familyMembers?.find((fm) => fm.id === familyMemberId)?.isHospitalized
      : household?.isHospitalized
  // The refetched flag wins, so it updates right after a submit / return without reloading the page.
  const isHospitalized = flagOf(refreshed.data) ?? flagOf(resident) ?? false

  const lifeRecordQuery = useLifeRecordQuery(subjectId, resides && canView)
  const lifeRecord = lifeRecordQuery.data ?? null
  const person = familyMemberId
    ? (refreshed.data ?? resident)?.familyMembers?.find((fm) => fm.id === familyMemberId)
    : (refreshed.data ?? resident)
  const isMccdCompleted = lifeRecord?.status === 'MCCD_COMPLETED'
  const isDeceased = isMccdCompleted || lifeRecord?.status === 'DEATH_RECORDED' || !!person?.isDeceased
  const isMccdPending = lifeRecord?.status === 'DEATH_INITIATED'

  // When the doctor confirms while this page is open, everything it shows about services is out of date.
  const queryClient = useQueryClient()
  const wasPending = useRef(false)
  useEffect(() => {
    if (wasPending.current && isDeceased) {
      void queryClient.invalidateQueries({ queryKey: ['residents'] })
      void queryClient.invalidateQueries({ queryKey: MEDICAL_KEYS.assignments.all })
    }
    wasPending.current = isMccdPending
  }, [isDeceased, isMccdPending, queryClient])

  const canRequestHospitalization = canManage && resides && !isDeceased && !isHospitalized && !activeHospitalization
  const canMarkReturned = canManage && !isDeceased && isHospitalized
  const canInitiateMccd = canManage && resides && !isDeceased && !isMccdPending && lifeRecordQuery.isSuccess

  const canPauseServices = managesServices && !isDeceased

  const [isMccdModalOpen, setIsMccdModalOpen] = useState(false)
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
    hasMenu: canRequestHospitalization || canMarkReturned || canPauseServices || canInitiateMccd,
    personName: person ? `${person.firstName} ${person.lastName || ''}`.trim() : '',
    lifeRecord,
    isDeceased,
    isMccdPending,
    isMccdCompleted,
    canInitiateMccd,
    isMccdModalOpen,
    setIsMccdModalOpen,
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
