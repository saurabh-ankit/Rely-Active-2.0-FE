import { useEffect, useState } from 'react'
import type { CenterItem } from '@/lib/types/centerInventory'

export type Pulse = { delta: number; key: number }

/** Quantity changes between refetches, per item, so moved stock can animate; each pulse clears after a moment. */
export function useStockPulses(items: CenterItem[], duration = 2400) {
  const [seen, setSeen] = useState(items)
  const [pulses, setPulses] = useState<Record<string, Pulse>>({})
  const [generation, setGeneration] = useState(0)

  if (seen !== items) {
    const before = new Map(seen.map((i) => [i.id, i.quantity]))
    const changed: Record<string, Pulse> = {}
    for (const item of items) {
      const old = before.get(item.id)
      if (old !== undefined && old !== item.quantity)
        changed[item.id] = { delta: item.quantity - old, key: generation + 1 }
    }
    setSeen(items)
    if (Object.keys(changed).length) {
      setGeneration(generation + 1)
      setPulses((p) => ({ ...p, ...changed }))
    }
  }

  useEffect(() => {
    if (!Object.keys(pulses).length) return
    const timer = setTimeout(() => setPulses({}), duration)
    return () => clearTimeout(timer)
  }, [pulses, duration])

  return pulses
}
