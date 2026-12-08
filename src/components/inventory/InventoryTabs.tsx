import type { ComponentProps } from 'react'
import { ResponsiveTabs } from '@/components/common/ResponsiveTabs'

/** Inventory tabs use the same tab style as the rest of the app (Assets, Tickets, Events…). */
export function InventoryTabs(props: Omit<ComponentProps<typeof ResponsiveTabs>, 'className'>) {
  return <ResponsiveTabs {...props} className="w-full min-w-0" />
}
