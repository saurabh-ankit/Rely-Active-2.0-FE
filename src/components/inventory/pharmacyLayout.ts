import type { CenterItem } from '@/lib/types/centerInventory'
import { ROOM } from './shelfLayout'

/*
 * Pharmacy room layout, in room units (1 unit = 1 cm). x runs along the right-hand wall, y along the left-hand wall.
 *
 * Items are grouped by pack type. Each pack type gets its own shelving column(s) ("bays"), one item per shelf,
 * A–Z with the eye-level shelves filled first. Bays fill the two walls first, then free-standing shelf rows that
 * are added across the floor one at a time, so the room grows with the stock list and never runs out of space.
 */

const { D, LEVELS } = ROOM
export const BAY_W = 90
export const AISLE = 110
/** Back panel of a free-standing row. */
export const ROW_BACK = 8
export const ROW_BAYS = 4
/** Rows start after the left wall's shelves and an aisle. */
export const ROW_X0 = D + AISLE
const ROW_Y0 = D + AISLE
const ROW_PITCH = ROW_BACK + D + AISLE
export const ROOM_X = 600
const MIN_Y = 480
/** Space in front of the last row for an aisle and the counter. */
const FRONT = 150
export const RUN_START = 48 // clear of the other wall's shelving in the corner
export const END_GAP = 66 // room for the end panel
const FILL_ORDER = [2, 1, 3, 0] // eye-level shelves first
export const SHELVES_PER_BAY = LEVELS.length

/** A straight run of shelving. axis = the direction it runs; base = where its shelves start on the other axis. */
export type Run = { id: string; axis: 'x' | 'y'; base: number; row: number | null; s0: number; s1: number }
export type Bay = { run: Run; index: number; s0: number; s1: number; type: string | null }
export type Slot = { run: Run; bay: number; level: number; s0: number; s1: number }
export type Placed = { slot: Slot; item: CenterItem }
export type Group = { type: string; label: string; items: CenterItem[]; bays: Bay[] }
/** A pack-type sign over consecutive bays of one run. */
export type Sign = { run: Run; s0: number; s1: number; label: string }
export type PharmacyLayout = {
  X: number
  Y: number
  rows: number
  runs: Run[]
  bays: Bay[]
  placed: Placed[]
  groups: Group[]
  signs: Sign[]
}

/** Shelf order of pack types; anything else follows, A–Z. */
const TYPE_ORDER = [
  'sheet',
  'strip',
  'bottle',
  'vial',
  'ampoule',
  'tube',
  'jar',
  'can',
  'container',
  'box',
  'carton',
  'pack',
  'packet',
  'pouch',
  'sachet',
  'bag',
  'sack',
  'roll',
  'bundle',
  'piece',
]
const rank = (type: string) => {
  const i = TYPE_ORDER.indexOf(type)
  return i === -1 ? TYPE_ORDER.length : i
}
export const packTypeLabel = (type: string) => {
  const word = type.charAt(0).toUpperCase() + type.slice(1)
  return /(x|ch|sh|s)$/i.test(type) ? `${word}es` : `${word}s`
}
const byName = (a: CenterItem, b: CenterItem) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })

/** Items grouped by pack type in shelf order, each group A–Z. */
export function groupByPackType(items: CenterItem[]) {
  const groups = new Map<string, CenterItem[]>()
  for (const item of items) {
    const type = (item.packType || 'box').toLowerCase()
    groups.set(type, [...(groups.get(type) ?? []), item])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([type, list]) => ({ type, label: packTypeLabel(type), items: [...list].sort(byName) }))
}

const roomDepth = (rows: number) => Math.max(MIN_Y, rows ? ROW_Y0 + rows * ROW_PITCH + FRONT : 0)
const wallBays = (length: number) => Math.max(0, Math.floor((length - END_GAP - RUN_START) / BAY_W))

function runsFor(rows: number) {
  const Y = roomDepth(rows)
  const right = wallBays(ROOM_X)
  const left = wallBays(Y)
  const runs: Run[] = [
    { id: 'right', axis: 'x', base: 0, row: null, s0: RUN_START, s1: RUN_START + right * BAY_W },
    { id: 'left', axis: 'y', base: 0, row: null, s0: RUN_START, s1: RUN_START + left * BAY_W },
  ]
  for (let r = 0; r < rows; r++)
    runs.push({
      id: `row-${r}`,
      axis: 'x',
      base: ROW_Y0 + r * ROW_PITCH + ROW_BACK,
      row: r,
      s0: ROW_X0,
      s1: ROW_X0 + ROW_BAYS * BAY_W,
    })
  return { Y, runs }
}
const bayCount = (run: Run) => Math.round((run.s1 - run.s0) / BAY_W)

export function buildPharmacyLayout(items: CenterItem[]): PharmacyLayout {
  const grouped = groupByPackType(items)
  const needed = grouped.reduce((n, g) => n + Math.ceil(g.items.length / SHELVES_PER_BAY), 0)

  // Add rows until every pack type has its columns.
  let rows = 0
  let { Y, runs } = runsFor(0)
  while (runs.reduce((n, r) => n + bayCount(r), 0) < needed) {
    rows++
    ;({ Y, runs } = runsFor(rows))
  }

  const bays: Bay[] = runs.flatMap((run) =>
    Array.from({ length: bayCount(run) }, (_, i) => ({
      run,
      index: i,
      s0: run.s0 + i * BAY_W,
      s1: run.s0 + (i + 1) * BAY_W,
      type: null as string | null,
    })),
  )

  const placed: Placed[] = []
  const groups: Group[] = []
  let next = 0
  for (const g of grouped) {
    const groupBays: Bay[] = []
    for (let start = 0; start < g.items.length; start += SHELVES_PER_BAY) {
      const bay = bays[next++]
      bay.type = g.type
      groupBays.push(bay)
      g.items.slice(start, start + SHELVES_PER_BAY).forEach((item, j) =>
        placed.push({
          item,
          slot: { run: bay.run, bay: bay.index, level: FILL_ORDER[j], s0: bay.s0, s1: bay.s1 },
        }),
      )
    }
    groups.push({ ...g, bays: groupBays })
  }

  // One sign per pack type per run it occupies.
  const signs: Sign[] = []
  for (const g of groups)
    for (const run of runs) {
      const own = g.bays.filter((b) => b.run === run)
      if (!own.length) continue
      signs.push({
        run,
        s0: Math.min(...own.map((b) => b.s0)),
        s1: Math.max(...own.map((b) => b.s1)),
        label: `${g.label} · ${g.items.length}`,
      })
    }

  return { X: ROOM_X, Y, rows, runs, bays, placed, groups, signs }
}
