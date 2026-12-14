import { useState } from 'react'
import { Switch } from '@/components/ui/switch'
import { useResidentInOutQuery } from '@/hooks/react-query/residentInOut'
import { personNoun } from '@/lib/clinicalSubject'
import { cn } from '@/lib/utils'
import { MarkInModal } from './MarkInModal'
import { MarkOutModal } from './MarkOutModal'

interface InOutSwitchProps {
  residentId: string
  /** Why the resident can't be marked out right now; coming back in is always allowed. */
  blockedReason?: string | null
}

/** IN by default. Flipping it only opens a popup: the switch moves once that is saved. */
export const InOutSwitch = ({ residentId, blockedReason }: InOutSwitchProps) => {
  const inOut = useResidentInOutQuery(residentId)
  const [modal, setModal] = useState<'out' | 'in' | null>(null)
  const isOut = inOut.data?.status === 'OUT'
  const blocked = !isOut && !!blockedReason
  const close = (open: boolean) => !open && setModal(null)

  return (
    <>
      <label
        title={blocked ? (blockedReason ?? undefined) : undefined}
        className={cn(
          'inline-flex items-center gap-2 rounded-full border bg-white px-3.5 py-1.5 text-xs font-bold shadow-2xs',
          isOut ? 'border-orange-300 text-orange-700' : 'border-emerald-200 text-emerald-700',
          blocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        )}
      >
        <Switch
          size="sm"
          checked={!isOut}
          disabled={!inOut.data || blocked}
          onCheckedChange={(on) => setModal(on ? 'in' : 'out')}
          aria-label={`The ${personNoun(residentId)} is ${isOut ? 'out. Mark in' : 'in. Mark out'}`}
          className="data-checked:bg-emerald-600 data-unchecked:bg-orange-400"
        />
        <span className="w-7">{isOut ? 'OUT' : 'IN'}</span>
      </label>
      <MarkOutModal open={modal === 'out'} onOpenChange={close} residentId={residentId} />
      <MarkInModal open={modal === 'in'} onOpenChange={close} residentId={residentId} />
    </>
  )
}
