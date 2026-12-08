import type { StockTransaction } from '@/lib/types/centerInventory'

// A tiny store so the forms can trigger the animation and the page plays it after the form unmounts.
let current: StockTransaction | null = null
const listeners = new Set<() => void>()
export const setStockMovement = (tx: StockTransaction | null) => {
  current = tx
  listeners.forEach((l) => l())
}
// While the 3D pharmacy room is on screen it plays its own delivery-cart animation instead of the overlay.
let scenes = 0
export const claimStockMovementScene = () => {
  scenes++
  return () => {
    scenes--
  }
}
/** Plays the shelf animation for a saved Stock In / PO receipt / Assign Items transaction. */
export const playStockMovement = (tx: StockTransaction) => {
  if (scenes === 0) setStockMovement(tx)
}
export const getStockMovement = () => current
export const subscribeStockMovement = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
