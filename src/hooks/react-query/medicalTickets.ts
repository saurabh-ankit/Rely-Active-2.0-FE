import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  assignMedicalTicketAPI,
  cancelMedicalTicketAPI,
  getMedicalAssigneesAPI,
  getMedicalTicketAlertsAPI,
  getMedicalTicketAPI,
  getMedicalTicketsAPI,
  type MedicalTicketListParams,
} from '@/lib/services/medicalTicketService'

const ROOT = 'medical-tickets'

/** The property's emergencies; checked every 10 s (no live connection to the server). */
export const useMedicalTickets = (locationId: string | null | undefined, params: MedicalTicketListParams) =>
  useQuery({
    queryKey: [ROOT, 'list', locationId, params],
    queryFn: () => getMedicalTicketsAPI(locationId!, params),
    enabled: !!locationId,
    refetchInterval: 10_000,
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[2] === locationId ? keepPreviousData(prev) : undefined),
  })

export const useMedicalTicket = (locationId: string | null | undefined, id: string | null) =>
  useQuery({
    queryKey: [ROOT, 'detail', locationId, id],
    queryFn: () => getMedicalTicketAPI(locationId!, id!),
    enabled: !!locationId && !!id,
    refetchInterval: 10_000,
  })

export const useMedicalAssignees = (locationId: string | null | undefined, id: string | null, enabled: boolean) =>
  useQuery({
    queryKey: [ROOT, 'assignees', locationId, id],
    queryFn: () => getMedicalAssigneesAPI(locationId!, id!),
    enabled: enabled && !!locationId && !!id,
    staleTime: 15_000,
  })

/** What still needs an admin: drives the dashboard banner and the repeating alarm. */
export const useMedicalTicketAlerts = (locationId: string | null | undefined, enabled: boolean) =>
  useQuery({
    queryKey: [ROOT, 'alerts', locationId],
    queryFn: () => getMedicalTicketAlertsAPI(locationId!),
    enabled: enabled && !!locationId,
    refetchInterval: 15_000,
    refetchIntervalInBackground: true,
    retry: false,
  })

const useRefreshAll = () => {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: [ROOT] })
}

export const useAssignMedicalTicket = (locationId: string | null | undefined) => {
  const refresh = useRefreshAll()
  return useMutation({
    mutationFn: (v: { id: string; assigneeUserId: string; confirmOffShift?: boolean; instruction?: string | null }) =>
      assignMedicalTicketAPI(locationId!, v.id, {
        assigneeUserId: v.assigneeUserId,
        confirmOffShift: v.confirmOffShift,
        instruction: v.instruction,
      }),
    onSettled: refresh,
  })
}

export const useCancelMedicalTicket = (locationId: string | null | undefined) => {
  const refresh = useRefreshAll()
  return useMutation({
    mutationFn: (v: { id: string; reason: string }) => cancelMedicalTicketAPI(locationId!, v.id, v.reason),
    onSettled: refresh,
  })
}
