import { useMemo } from 'react'
import { format } from 'date-fns'
import { useServicePausesQuery } from '@/hooks/react-query/servicePause'
import type { ServiceAvailability } from '@/lib/types/medical'
import type { PausableServiceType, ServicePause } from '@/lib/types/servicePause'

export type PausedLookup = (serviceType: PausableServiceType, sourceId?: string | null) => ServicePause | undefined

/** The resident's open pauses, looked up by the service record they hold. Without an id nothing is paused. */
export function usePausedServices(residentId?: string): PausedLookup {
  const { data } = useServicePausesQuery(residentId)
  return useMemo<PausedLookup>(() => {
    const byKey = new Map((data ?? []).map((pause) => [`${pause.serviceType}:${pause.sourceId}`, pause]))
    return (serviceType, sourceId) => (sourceId ? byKey.get(`${serviceType}:${sourceId}`) : undefined)
  }, [data])
}

/** "Paused since 03 Dec 2026, 1:24 PM · Resume by 10 Dec 2026 · Hospitalized" */
export const pauseSummary = (pause: ServicePause) =>
  [
    `Paused since ${format(new Date(pause.pausedAt), 'dd MMM yyyy, h:mm a')}`,
    pause.expectedResumeDate
      ? `Resume by ${format(new Date(`${pause.expectedResumeDate}T00:00:00`), 'dd MMM yyyy')}`
      : null,
    pause.reason,
  ]
    .filter(Boolean)
    .join(' · ')

/** "Hospitalized since 03 Dec 2026, 1:24 PM · Fever" */
export const availabilitySummary = ({ status, since, reason }: ServiceAvailability) =>
  [
    `${status === 'HOSPITALIZED' ? 'Hospitalized' : 'Paused'}${since ? ` since ${format(new Date(since), 'dd MMM yyyy, h:mm a')}` : ''}`,
    reason,
  ]
    .filter(Boolean)
    .join(' · ')
