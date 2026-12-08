import * as THREE from 'three'
import { ROOM, colorFor } from './shelfLayout'
import type { Run, Slot } from './pharmacyLayout'
import { blisterTexture, geometry, standard, textured, v3, type P3 } from './room3dAssets'

/* Shelf geometry and pack models for the 3D pharmacy room. Room units are cm; see room3dAssets for the mapping. */

const { D, LEVELS, BOARD, SHELF_TOP } = ROOM
export const LEVEL_GAP = LEVELS[1] - LEVELS[0]

/** Something that runs along an axis: x-runs face +y (like the right wall), y-runs face +x (like the left wall). */
export type Side = Pick<Run, 'axis' | 'base'>
export const RIGHT: Side = { axis: 'x', base: 0 }
export const LEFT: Side = { axis: 'y', base: 0 }
/** A point on a shelf run (room units): s = along it, d = out from its back, z = height. */
export const at = (side: Side, s: number, d: number, z: number): P3 =>
  side.axis === 'x' ? [s, side.base + d, z] : [side.base + d, s, z]
/** Packs turn to face out of their run. */
export const faceAngle = (side: Side) => (side.axis === 'x' ? 0 : Math.PI / 2)
export const slotKey = (s: Pick<Slot, 'run' | 'bay' | 'level'>) => `${s.run.id}-${s.bay}-${s.level}`
export const slotCenter = (s: Slot) => v3(at(s.run, (s.s0 + s.s1) / 2, D / 2, LEVELS[s.level] + LEVEL_GAP / 2))

/* ------------------------------------------------------------------ */
/* How packs sit on a shelf: one model per pack, in rows and layers     */
/* ------------------------------------------------------------------ */

/** Space one pack takes on the shelf, in room units: w along the shelf, d front-to-back, h tall. */
type Footprint = { w: number; d: number; h: number; stack: boolean }
const FOOTPRINTS: Record<string, Footprint> = {
  sheet: { w: 12, d: 5, h: 15, stack: false },
  strip: { w: 6, d: 5, h: 15, stack: false },
  bottle: { w: 10, d: 10, h: 15, stack: false },
  vial: { w: 6, d: 6, h: 9, stack: false },
  ampoule: { w: 5, d: 5, h: 10, stack: false },
  jar: { w: 13, d: 13, h: 11, stack: true },
  can: { w: 10, d: 10, h: 12, stack: true },
  tube: { w: 8, d: 6, h: 17, stack: false },
  roll: { w: 7, d: 11, h: 10, stack: true },
  container: { w: 14, d: 14, h: 9, stack: true },
  bag: { w: 13, d: 11, h: 15, stack: false },
  sack: { w: 13, d: 11, h: 15, stack: false },
  pack: { w: 10, d: 5, h: 12, stack: false },
  packet: { w: 10, d: 5, h: 12, stack: false },
  pouch: { w: 10, d: 5, h: 12, stack: false },
  sachet: { w: 10, d: 5, h: 12, stack: false },
  bundle: { w: 13, d: 9, h: 8, stack: true },
  piece: { w: 7, d: 7, h: 5, stack: true },
}
const BOX_FOOTPRINT: Footprint = { w: 13, d: 10, h: 9.5, stack: true }
/** Upper bound per section so a huge stock count cannot flood the GPU; the rest shows as "+N". */
const MAX_PER_SLOT = 72

export type PackGrid = { f: Footprint; cols: number; rows: number; capacity: number }
export function packGrid(slot: Pick<Slot, 's0' | 's1' | 'level'>, packType: string): PackGrid {
  const f = FOOTPRINTS[packType.toLowerCase()] ?? BOX_FOOTPRINT
  const cols = Math.max(1, Math.floor((slot.s1 - slot.s0 - 8) / f.w))
  const rows = Math.max(1, Math.floor((D - 4) / f.d))
  const ceiling = slot.level === LEVELS.length - 1 ? SHELF_TOP : LEVELS[slot.level + 1]
  const clear = ceiling - LEVELS[slot.level] - BOARD - 3
  const layers = f.stack ? Math.max(1, Math.floor(clear / f.h)) : 1
  return { f, cols, rows, capacity: Math.min(MAX_PER_SLOT, cols * rows * layers) }
}

/** Where pack i of n stands: front row first (centred), then rows behind, then layers on top. */
export function packSpot(slot: Slot, grid: PackGrid, i: number, n: number): P3 {
  const { f, cols, rows } = grid
  const perLayer = cols * rows
  const layer = Math.floor(i / perLayer)
  const row = Math.floor((i % perLayer) / cols)
  const col = i % cols
  const rowStart = layer * perLayer + row * cols
  const inRow = Math.max(1, Math.min(cols, n - rowStart))
  const s = (slot.s0 + slot.s1) / 2 + (col - (inRow - 1) / 2) * f.w
  const d = D - 2 - f.d / 2 - row * f.d
  return at(slot.run, s, d, LEVELS[slot.level] + BOARD + layer * f.h)
}

/* ------------------------------------------------------------------ */
/* Pack models — origin at the bottom centre, front facing +z          */
/* ------------------------------------------------------------------ */

type V = [number, number, number]
/** One mesh of a pack model. Models are data so they can be drawn one by one or batched (instanced). */
export type Part = {
  geometry: THREE.BufferGeometry
  material: THREE.Material | THREE.Material[]
  position: V
  rotation?: V
  scale?: V
  /** The item colour this part is painted in. Batches draw it white and tint each copy, so items share batches. */
  tint?: string
}

export function packParts(packType: string, colorKey: string): Part[] {
  const { body, light } = colorFor(colorKey)
  const B = standard(body)
  const L = standard(light)
  const W = standard('#ffffff', { roughness: 0.35 })
  const foil = standard('#d8dee6', { metalness: 0.4, roughness: 0.35 })
  const glass = standard('#eef6ff', { transparent: true, opacity: 0.8, roughness: 0.15 })
  const m = (geo: THREE.BufferGeometry, material: THREE.Material, y: number, extra: Partial<Part> = {}): Part => ({
    geometry: geo,
    material,
    position: [0, y, 0],
    ...(material === B ? { tint: body } : material === L ? { tint: light } : {}),
    ...extra,
  })
  // Blister card: a foil slab with the printed face just in front of it.
  const card = (cols: number, w: number): Part[] => {
    const face = textured(`blister-${cols}-${body}`, blisterTexture(cols, 5, body, light))
    return [
      { geometry: geometry.box(w, 0.15, 0.008), material: foil, position: [0, 0.075, 0] },
      { geometry: geometry.plane(w, 0.15), material: face, position: [0, 0.075, 0.0041] },
    ]
  }
  const sideways: Partial<Part> = { rotation: [0, 0, Math.PI / 2] }
  switch (packType.toLowerCase()) {
    case 'sheet':
      return card(2, 0.1)
    case 'strip':
      return card(1, 0.045)
    case 'bottle':
      return [
        m(geometry.cyl(0.042, 0.042, 0.12), W, 0.06),
        m(geometry.cyl(0.0425, 0.0425, 0.05), L, 0.06),
        m(geometry.cyl(0.026, 0.026, 0.028), B, 0.134),
      ]
    case 'vial':
      return [
        m(geometry.cyl(0.022, 0.022, 0.065), glass, 0.0325),
        m(geometry.cyl(0.02, 0.02, 0.03), L, 0.017),
        m(geometry.cyl(0.024, 0.024, 0.02), B, 0.075),
      ]
    case 'ampoule':
      return [
        m(geometry.cyl(0.018, 0.018, 0.05), glass, 0.025),
        m(geometry.cyl(0.017, 0.017, 0.022), L, 0.012),
        m(geometry.cyl(0.008, 0.012, 0.022), glass, 0.061),
        m(geometry.cyl(0.0095, 0.0095, 0.004), B, 0.064),
        m(geometry.sphere(0.012), glass, 0.081),
      ]
    case 'jar':
      return [
        m(geometry.cyl(0.055, 0.055, 0.075), W, 0.0375),
        m(geometry.cyl(0.0555, 0.0555, 0.035), L, 0.0375),
        m(geometry.cyl(0.057, 0.057, 0.022), B, 0.086),
      ]
    case 'can':
      return [
        m(geometry.cyl(0.04, 0.04, 0.11), L, 0.055),
        m(geometry.cyl(0.0405, 0.0405, 0.012), B, 0.02),
        m(geometry.cyl(0.0405, 0.0405, 0.012), B, 0.09),
        m(geometry.cyl(0.041, 0.041, 0.005), standard('#cbd5e1', { metalness: 0.6, roughness: 0.3 }), 0.1125),
      ]
    case 'tube':
      return [
        m(geometry.cyl(0.016, 0.016, 0.03), B, 0.015),
        m(geometry.cyl(0.033, 0.022, 0.12), L, 0.09),
        m(geometry.box(0.07, 0.012, 0.008), B, 0.155),
      ]
    case 'roll':
      return [
        m(geometry.cyl(0.05, 0.05, 0.055), L, 0.05, sideways),
        m(geometry.cyl(0.018, 0.018, 0.056), standard('#ffffff'), 0.05, sideways),
      ]
    case 'container':
      return [m(geometry.cyl(0.06, 0.05, 0.07), L, 0.035), m(geometry.cyl(0.062, 0.062, 0.015), B, 0.0775)]
    case 'bag':
    case 'sack':
      return [
        m(geometry.sphere(0.055), L, 0.06, { scale: [1, 1.15, 0.8] }),
        m(geometry.cyl(0.014, 0.02, 0.03), B, 0.13),
      ]
    case 'pack':
    case 'packet':
    case 'pouch':
    case 'sachet':
      return [
        m(geometry.box(0.085, 0.12, 0.03), L, 0.06),
        m(geometry.box(0.086, 0.015, 0.031), B, 0.1125),
        { geometry: geometry.box(0.05, 0.035, 0.002), material: W, position: [0, 0.055, 0.0155] },
      ]
    case 'bundle':
      return [
        ...[0.0125, 0.0375, 0.0625].map((y) => m(geometry.box(0.11, 0.024, 0.07), L, y)),
        m(geometry.box(0.02, 0.078, 0.072), B, 0.039),
      ]
    case 'piece':
      return [
        m(geometry.box(0.05, 0.05, 0.05), L, 0.025),
        { geometry: geometry.box(0.02, 0.02, 0.002), material: B, position: [0, 0.025, 0.026], tint: body },
      ]
    default: // box, carton and anything new
      return [
        m(geometry.box(0.11, 0.085, 0.08), L, 0.0425),
        m(geometry.box(0.111, 0.02, 0.081), B, 0.075),
        { geometry: geometry.box(0.06, 0.03, 0.002), material: W, position: [0, 0.04, 0.041] },
      ]
  }
}

const euler = new THREE.Euler()
const quat = new THREE.Quaternion()
/** A part's own transform inside its pack. */
export function partMatrix(part: Part, out = new THREE.Matrix4()) {
  euler.set(...(part.rotation ?? [0, 0, 0]))
  quat.setFromEuler(euler)
  return out.compose(new THREE.Vector3(...part.position), quat, new THREE.Vector3(...(part.scale ?? [1, 1, 1])))
}
/** Identifies parts that can share one batch: same geometry and same material(s). */
export const partKey = (part: Part) =>
  `${part.geometry.uuid}|${(Array.isArray(part.material) ? part.material : [part.material]).map((x) => x.uuid).join(',')}`
