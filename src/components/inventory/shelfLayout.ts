import type { CenterItem } from '@/lib/types/centerInventory'

/** Only the Pharmacy category is shown as the 3D pharmacy room; every other category uses the flat shelf. */
export const isPharmacyCategory = (name: string) => /^\s*pharmacy\s*$/i.test(name)

export const packsOf = (quantity: number, packQuantity: number) =>
  quantity <= 0 ? 0 : Math.ceil(quantity / Math.max(1, packQuantity))

export type Tone = 'out' | 'low' | 'ok'
export const toneOf = (item: CenterItem): Tone =>
  item.quantity <= 0 ? 'out' : item.quantity < item.threshold ? 'low' : 'ok'

/* Item colours: a stable colour per item name (shared by 2D art, SVG room and 3D room). */
const palette = [
  { body: '#0e7490', light: '#a5f3fc' },
  { body: '#005390', light: '#bfdbfe' },
  { body: '#7c3aed', light: '#ddd6fe' },
  { body: '#be123c', light: '#fecdd3' },
  { body: '#b45309', light: '#fde68a' },
  { body: '#047857', light: '#a7f3d0' },
]
export const colorFor = (key: string) => {
  let h = 0
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return palette[h % palette.length]
}

export const tagFill: Record<Tone, string> = { ok: '#d1fae5', low: '#fef3c7', out: '#fee2e2' }
export const tagText: Record<Tone, string> = { ok: '#065f46', low: '#92400e', out: '#991b1b' }
export const toneLabel: Record<Tone, string> = { ok: 'In stock', low: 'Below reorder level', out: 'Out of stock' }

/* Shelf unit dimensions for the 3D pharmacy room, in room units (1 unit = 1 cm). */
export const ROOM = {
  H: 230, // wall height
  T: 14, // wall thickness
  D: 42, // shelf depth
  LEVELS: [16, 59, 102, 145], // shelf board heights, bottom to top
  BOARD: 9,
  SHELF_TOP: 145 + 46,
} as const
