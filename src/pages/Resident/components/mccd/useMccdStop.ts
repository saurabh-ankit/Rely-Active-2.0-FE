import { format } from 'date-fns'
import { useLifeRecordQuery } from '@/hooks/react-query/lifeRecord'
import type { LifeRecord } from '@/lib/types/lifeRecord'
import { toDateInputValue } from '../medical/clinicalFormUtils'

/**
 * When a recorded death stopped the person's services: at the incident, or at the time of death for
 * one recorded from a hospital certificate. Empty while no death is recorded.
 */
const stopMoments = (record: LifeRecord | null | undefined): Date[] =>
  record?.confirmedDeathAt ? [new Date(record.incidentAt), new Date(record.confirmedDeathAt)] : []

/** For records ending on a day (medicines, food plans): was it the day the death stopped them? */
export const stoppedOnDay = (record: LifeRecord | null | undefined, day: string | null | undefined) =>
  !!day && stopMoments(record).some((moment) => format(moment, 'yyyy-MM-dd') === toDateInputValue(day))

/** Tells which of a person's services were ended by their recorded death, rather than earlier. */
export function useMccdStop(subjectId: string) {
  const { data: record } = useLifeRecordQuery(subjectId)
  const moments = stopMoments(record)
  return {
    isStopped: moments.length > 0,
    wasStoppedOn: (day: string | null | undefined) => stoppedOnDay(record, day),
    /** The same for records stamped with a time (care tasks), to the minute. */
    wasStoppedAt: (time: string | null | undefined) =>
      !!time && moments.some((moment) => Math.abs(new Date(time).getTime() - moment.getTime()) < 60_000),
  }
}
