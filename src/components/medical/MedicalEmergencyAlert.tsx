import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellOff, Siren } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useMedicalTicketAlerts } from '@/hooks/react-query/medicalTickets'
import { useLocationContext } from '@/hooks/useLocation'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import { playNotificationSound } from '@/utils/notificationSound'

/** How often the alarm repeats while an emergency is unassigned. */
const REPEAT_MS = 20_000

/**
 * Medical admins: a red banner on every page while a resident's emergency is waiting for a doctor
 * or nurse, with the medical alarm repeating every 20 s (when notification sound is on). "Silence"
 * stops the alarm until another emergency comes in; the banner stays until someone is assigned.
 */
export function MedicalEmergencyAlert() {
  const navigate = useNavigate()
  const { selectedLocationId } = useLocationContext()
  const canView = useResourceAccess(RESOURCE.MEDICAL_EMERGENCY_TICKETS).canView
  const { data } = useMedicalTicketAlerts(selectedLocationId, canView)
  const unassigned = useMemo(() => data?.unassigned ?? [], [data?.unassigned])
  const notSeen = data?.notSeen ?? []

  // Silenced for these tickets; a new one rings again.
  const [silencedIds, setSilencedIds] = useState<string[]>([])
  const ringing = unassigned.some((t) => !silencedIds.includes(t.id))

  const ringingRef = useRef(ringing)
  useEffect(() => {
    ringingRef.current = ringing
  }, [ringing])

  useEffect(() => {
    if (!ringing) return
    playNotificationSound({ kind: 'medical' })
    const timer = window.setInterval(() => {
      if (ringingRef.current) playNotificationSound({ kind: 'medical' })
    }, REPEAT_MS)
    return () => window.clearInterval(timer)
  }, [ringing])

  if (!canView || (unassigned.length === 0 && notSeen.length === 0)) return null

  const first = unassigned[0] ?? notSeen[0]
  const open = () => navigate(`/admin/medical?section=emergencies&ticketId=${first.id}`)
  const urgent = unassigned.length > 0

  return (
    <div
      role="alert"
      className={`mb-3 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 shadow-sm ${
        urgent ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-amber-300 bg-amber-50 text-amber-900'
      }`}
    >
      <span className={`rounded-xl p-2 ${urgent ? 'animate-pulse bg-rose-600 text-white' : 'bg-amber-500 text-white'}`}>
        <Siren className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">
          {urgent
            ? `${unassigned.length} medical emergenc${unassigned.length === 1 ? 'y' : 'ies'} waiting for a doctor or nurse`
            : `${notSeen.length} assigned emergenc${notSeen.length === 1 ? 'y has' : 'ies have'} not been seen yet`}
        </p>
        <p className="truncate text-xs opacity-80">
          {first.emergencyLabel} · {first.person.name}
          {first.flatLabel ? ` · ${first.flatLabel}` : ''} · {first.ticketNumber}
          {first.waitingMinutes != null ? ` · waiting ${first.waitingMinutes} min` : ''}
        </p>
      </div>
      {ringing && (
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 bg-white"
          onClick={() => setSilencedIds((ids) => [...new Set([...ids, ...unassigned.map((t) => t.id)])])}
        >
          <BellOff className="size-4" /> Silence
        </Button>
      )}
      <Button size="sm" className={urgent ? 'bg-rose-600 hover:bg-rose-700' : ''} onClick={open}>
        {urgent ? 'Assign now' : 'Open'}
      </Button>
    </div>
  )
}
