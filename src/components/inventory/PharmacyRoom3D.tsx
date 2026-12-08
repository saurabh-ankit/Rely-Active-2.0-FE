import { memo, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { CameraControls, Html, OrthographicCamera, type CameraControlsImpl } from '@react-three/drei'
import * as THREE from 'three'
import { Minus, Plus, RotateCcw, X as Close } from 'lucide-react'
import type { CenterItem } from '@/lib/types/centerInventory'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import { ROOM, packsOf, tagText, toneLabel, toneOf } from './shelfLayout'
import {
  BAY_W,
  ROW_BACK,
  buildPharmacyLayout,
  type Group,
  type Placed,
  type Run,
  type Sign,
  type Slot,
} from './pharmacyLayout'
import { useStockPulses, type Pulse } from './useStockPulses'
import { claimStockMovementScene } from './stockMovement'
import { K, disposeRoomAssets, floorTexture, geometry, hiddenMaterial, standard, v3, type P3 } from './room3dAssets'
import {
  LEFT,
  LEVEL_GAP,
  RIGHT,
  at,
  faceAngle,
  packGrid,
  packParts,
  packSpot,
  slotCenter,
  slotKey,
  type Side,
} from './room3dShelf'
import { MergedBlocks, RunPacks, RunTags, type BlockSpec, type TagSpec } from './PharmacyRunParts'

const { H, T, D, LEVELS, BOARD, SHELF_TOP } = ROOM
/** Camera distance from its target; orthographic, so this only has to clear the largest room. */
const CAM_DIST = 120
/** Zoom that fits a room of X × Y in the canvas. */
const fitZoomFor = (size: { width: number; height: number }, X: number, Y: number) =>
  Math.min(size.width / ((X + Y) * K * Math.cos(Math.PI / 6) + 0.7), size.height / ((X + Y) * K * 0.5 + H * K + 0.9))

/* Delivery timeline (seconds): the cart rolls in, waits while packs move, then rolls out. */
const ARRIVE = 1.3
const DEPART = 2.3
const CART_DONE = 3.5
/** Pulses last long enough for the whole cart trip. */
const PULSE_MS = 4000
/** Frame step cap, so a slow or backgrounded frame never skips a whole animation. */
const step = (dt: number) => Math.min(dt, 1 / 20)

type RigApi = {
  zoomBy: (factor: number) => void
  reset: () => void
  focus: (slot: Slot) => void
  /** Frames shelf sections (where stock just moved, or a pack type's columns) and the aisle in front of them. */
  watch: (slots: Slot[]) => void
}
const smooth = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/** Camera direction for a run: turned a little towards it so its shelves face the camera. */
const viewFrom = (side: Side) =>
  new THREE.Vector3(side.axis === 'x' ? 0.55 : 1, 0.75, side.axis === 'x' ? 1 : 0.55)
    .normalize()
    .multiplyScalar(CAM_DIST)

/* ------------------------------------------------------------------ */
/* Simple building blocks                                              */
/* ------------------------------------------------------------------ */

/** Axis-aligned block between two room-unit corners. */
function Block({ a, b, color, material }: { a: P3; b: P3; color?: string; material?: THREE.Material }) {
  const center = v3([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  const size: [number, number, number] = [
    Math.abs(b[0] - a[0]) * K,
    Math.abs(b[2] - a[2]) * K,
    Math.abs(b[1] - a[1]) * K,
  ]
  return <mesh position={center} geometry={geometry.box(...size)} material={material ?? standard(color ?? '#ffffff')} />
}

function Cross({ wall, s, d, z, size = 26 }: { wall: Side; s: number; d: number; z: number; size?: number }) {
  const t = size / 6
  const blue = standard('#1d8cf8', { emissive: '#1d8cf8', emissiveIntensity: 0.35 })
  return (
    <>
      <Block a={at(wall, s - t, d, z - size / 2)} b={at(wall, s + t, d + 1.5, z + size / 2)} material={blue} />
      <Block a={at(wall, s - size / 2, d, z - t)} b={at(wall, s + size / 2, d + 1.5, z + t)} material={blue} />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Pack models — origin at the bottom centre, front facing +z          */
/* ------------------------------------------------------------------ */

function PackModel({ packType, colorKey }: { packType: string; colorKey: string }) {
  return (
    <>
      {packParts(packType, colorKey).map((part, i) => (
        <mesh
          key={i}
          geometry={part.geometry}
          material={part.material}
          position={part.position}
          rotation={part.rotation}
          scale={part.scale}
        />
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Animated pack: drops onto the shelf, or slides off it when leaving  */
/* ------------------------------------------------------------------ */

function Pack({
  position,
  side,
  delay,
  leaving,
  leaveDelay,
  instant = false,
  children,
}: {
  position: [number, number, number]
  side: Side
  delay: number
  /** Already on the shelf: no drop-in. */
  instant?: boolean
  leaving: boolean
  /** Seconds to wait before sliding off (until the cart has arrived). */
  leaveDelay: number
  children: ReactNode
}) {
  const ref = useRef<THREE.Group>(null)
  const invalidate = useThree((s) => s.invalidate)
  const clock = useRef(instant ? 1 : -delay)
  const out = useRef(0)
  const wait = useRef(0)
  useEffect(() => invalidate(), [invalidate, leaving])
  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    if (leaving) {
      if (wait.current < leaveDelay) {
        wait.current += step(dt)
        invalidate()
        return
      }
      out.current = Math.min(1, out.current + step(dt) / 0.55)
      const p = out.current
      // Off the front edge of the shelf, falling and shrinking.
      const forward = 0.3 * p
      g.position.set(
        position[0] + (side.axis === 'y' ? forward : 0),
        position[1] - 0.25 * p * p,
        position[2] + (side.axis === 'x' ? forward : 0),
      )
      g.scale.setScalar(1 - p)
      if (p < 1) invalidate()
      return
    }
    if (clock.current >= 0.6) return
    clock.current += step(dt)
    const t = Math.max(0, Math.min(1, clock.current / 0.5))
    // easeOutBack: lands with a little bounce.
    const c = 1.7
    const e = t === 0 ? 0 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
    g.position.set(position[0], position[1] + 0.35 * (1 - e), position[2])
    g.scale.setScalar(t === 0 ? 0 : Math.min(1, 0.6 + 0.4 * e))
    invalidate()
  })
  return (
    <group ref={ref} position={position} rotation={[0, faceAngle(side), 0]} scale={instant ? 1 : 0}>
      {children}
    </group>
  )
}

/**
 * The packs of an item whose stock is changing, drawn one by one so they can move: packs that were already there
 * stay put, new ones drop in once the cart has arrived, and removed ones slide off into it. Settled items are drawn
 * in batches by RunPacks instead.
 */
function SlotPacks({ slot, item, pulse }: { slot: Slot; item: CenterItem; pulse: Pulse }) {
  const grid = packGrid(slot, item.packType)
  const units = Math.min(grid.capacity, packsOf(item.quantity, item.packQuantity))
  const before = Math.min(grid.capacity, packsOf(Math.max(0, item.quantity - pulse.delta), item.packQuantity))
  const [shown, setShown] = useState(Math.max(units, before))
  if (units > shown) setShown(units)
  useEffect(() => {
    if (units >= shown) return
    const t = setTimeout(() => setShown(units), ARRIVE * 1000 + 650)
    return () => clearTimeout(t)
  }, [units, shown])
  const count = Math.max(units, shown)
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Pack
          key={i}
          // Packs that are leaving stay where they stood until they are gone.
          position={v3(packSpot(slot, grid, i, i < units ? units : count))}
          side={slot.run}
          instant={i < Math.min(before, units)}
          leaving={i >= units}
          leaveDelay={ARRIVE}
          // New stock drops in once the delivery cart has pulled up.
          delay={ARRIVE + (Math.max(0, i - before) % 12) * 0.05}
        >
          <PackModel packType={item.packType} colorKey={item.name} />
        </Pack>
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Delivery cart: brings stock in, or collects stock going out          */
/* ------------------------------------------------------------------ */

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const easeIn = (t: number) => t * t * t

function CartModel() {
  const frame = standard('#005390', { metalness: 0.3, roughness: 0.4 })
  const deck = standard('#e2e8f0', { roughness: 0.5 })
  const tyre = standard('#334155', { roughness: 0.8 })
  const corners = [
    [-0.22, -0.14],
    [-0.22, 0.14],
    [0.22, -0.14],
    [0.22, 0.14],
  ] as const
  return (
    <>
      <mesh geometry={geometry.box(0.5, 0.025, 0.34)} material={deck} position={[0, 0.16, 0]} />
      <mesh geometry={geometry.box(0.5, 0.03, 0.012)} material={frame} position={[0, 0.18, 0.17]} />
      <mesh geometry={geometry.box(0.5, 0.03, 0.012)} material={frame} position={[0, 0.18, -0.17]} />
      <mesh geometry={geometry.box(0.46, 0.015, 0.3)} material={deck} position={[0, 0.07, 0]} />
      {corners.map(([x, z]) => (
        <group key={`${x}${z}`}>
          <mesh geometry={geometry.cyl(0.008, 0.008, 0.12)} material={frame} position={[x, 0.11, z]} />
          <mesh
            geometry={geometry.cyl(0.032, 0.032, 0.02)}
            material={tyre}
            position={[x, 0.032, z]}
            rotation={[Math.PI / 2, 0, 0]}
          />
        </group>
      ))}
      {/* Push handle at the back (+x) */}
      {[-0.15, 0.15].map((z) => (
        <mesh key={z} geometry={geometry.cyl(0.009, 0.009, 0.3)} material={frame} position={[0.245, 0.32, z]} />
      ))}
      <mesh
        geometry={geometry.cyl(0.012, 0.012, 0.32)}
        material={frame}
        position={[0.245, 0.47, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
    </>
  )
}

/**
 * Rolls along the aisle to the item's section. Stock in: arrives loaded and unloads onto the shelf.
 * Stock out: arrives empty, the packs leave the shelf into it, and it rolls away loaded.
 */
function DeliveryCart({
  slot,
  item,
  pulse,
  roomX,
  roomY,
}: {
  slot: Slot
  item: CenterItem
  pulse: Pulse
  roomX: number
  roomY: number
}) {
  const ref = useRef<THREE.Group>(null)
  const loads = useRef<(THREE.Group | null)[]>([])
  const invalidate = useThree((s) => s.invalidate)
  const clock = useRef(0)
  const incoming = pulse.delta > 0
  const carried = Math.min(6, Math.max(1, packsOf(Math.abs(pulse.delta), item.packQuantity)))
  // Down the middle of the aisle in front of the run, in from the open side of the room.
  const aisle = D + 55
  const start = v3(at(slot.run, (slot.run.axis === 'x' ? roomX : roomY) + 40, aisle, 0))
  const stop = v3(at(slot.run, (slot.s0 + slot.s1) / 2, aisle, 0))

  useFrame((_, dt) => {
    const g = ref.current
    if (!g || clock.current > CART_DONE) return
    clock.current = Math.min(CART_DONE + 0.01, clock.current + step(dt))
    const t = clock.current
    // Position along the aisle (0 = outside the room, 1 = at the section).
    const p =
      t < ARRIVE ? easeOut(t / ARRIVE) : t < DEPART ? 1 : 1 - easeIn(Math.min(1, (t - DEPART) / (CART_DONE - DEPART)))
    g.position.set(start[0] + (stop[0] - start[0]) * p, 0, start[2] + (stop[2] - start[2]) * p)
    // Fade in at the door and out on the way back.
    g.scale.setScalar(Math.min(1, t / 0.25, Math.max(0, (CART_DONE - t) / 0.25)))
    // The load: unloaded one by one (stock in) or loaded one by one (stock out) while parked.
    const share = (DEPART - ARRIVE - 0.2) / carried
    loads.current.forEach((pack, i) => {
      if (!pack) return
      const k = Math.max(0, Math.min(1, (t - ARRIVE - i * share) / 0.2))
      pack.scale.setScalar(incoming ? 1 - k : k)
    })
    invalidate()
  })

  return (
    <group ref={ref} position={start} rotation={[0, slot.run.axis === 'x' ? 0 : -Math.PI / 2, 0]} scale={0}>
      {/* A full-size trolley (about 90 cm long) */}
      <group scale={1.8}>
        <CartModel />
      </group>
      {Array.from({ length: carried }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            loads.current[i] = el
          }}
          position={[-0.28 + (i % 3) * 0.19, 0.31, i < 3 ? 0.12 : -0.12]}
          scale={incoming ? 1 : 0}
        >
          <PackModel packType={item.packType} colorKey={item.name} />
        </group>
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Shelving                                                            */
/* ------------------------------------------------------------------ */

type ShelfEvents = {
  onOver: (id: string) => void
  onOut: (id: string) => void
  onPick: (placed: Placed) => void
}

/** One run of shelving (a wall, or a free-standing row): a column per bay, four shelves each. */
const Shelving = memo(function Shelving({
  run,
  entries,
  pulses,
  signs,
  room,
  events,
  order,
}: {
  run: Run
  /** The items on this run. */
  entries: Placed[]
  pulses: Record<string, Pulse>
  signs: Sign[]
  room: { X: number; Y: number }
  events: ShelfEvents
  /** Position in the room, for the opening animation. */
  order: number
}) {
  const size = useThree((st) => st.size)
  const cutAmount = useRef(0)
  const hovered = useRef<string | null>(null)
  const bays = Math.round((run.s1 - run.s0) / BAY_W)
  const free = run.row !== null
  const bySlot = useMemo(() => new Map(entries.map((e) => [slotKey(e.slot), e])), [entries])

  // Frame: panels, plinth, cornice, uprights and boards, merged per colour.
  const blocks = useMemo(() => {
    const end = (s: number, d: number, z: number) => at(run, s, d, z)
    // Free-standing rows have their own back panel and end panels; wall runs lean on the wall.
    const back = free ? -ROW_BACK : 0
    const list: BlockSpec[] = [
      { a: end(run.s0, back, free ? 0 : LEVELS[0]), b: end(run.s1, 1, SHELF_TOP), color: '#e4ecf3' },
      { a: end(run.s0, back, 0), b: end(run.s1, D + 2, LEVELS[0]), color: '#e2e8f0' },
      { a: end(run.s0 - 3, back, SHELF_TOP), b: end(run.s1 + 3, D + 4, SHELF_TOP + 7), color: '#ffffff' },
    ]
    if (free)
      list.push(
        { a: end(run.s0 - 4, back, 0), b: end(run.s0, D + 3, SHELF_TOP + 7), color: '#f8fafc' },
        { a: end(run.s1, back, 0), b: end(run.s1 + 4, D + 3, SHELF_TOP + 7), color: '#f8fafc' },
      )
    for (let c = 0; c <= bays; c++) {
      const s = run.s0 + c * BAY_W
      list.push({ a: end(s - 1.5, 0, LEVELS[0]), b: end(s + 1.5, D + 2, SHELF_TOP), color: '#f1f5f9' })
    }
    for (let bay = 0; bay < bays; bay++)
      for (const z of LEVELS)
        list.push({
          a: end(run.s0 + bay * BAY_W + 1.5, 0, z),
          b: end(run.s0 + (bay + 1) * BAY_W - 1.5, D, z + BOARD),
          color: '#f8fafc',
        })
    return list
  }, [run, free, bays])
  // Pack-type sign boards over each pack type's columns (hidden with the rest when a row is cut away).
  const boards = useMemo(
    () =>
      signs.map((sign): BlockSpec => ({
        a: at(run, sign.s0 + 4, D + 2, SHELF_TOP + 8),
        b: at(run, sign.s1 - 4, D + 4.5, SHELF_TOP + 28),
        color: '#005390',
      })),
    [run, signs],
  )

  // Name tags on every shelf edge (blank on empty shelves).
  const tags = useMemo(() => {
    const list: TagSpec[] = []
    for (let bay = 0; bay < bays; bay++)
      LEVELS.forEach((z, level) => {
        const s0 = run.s0 + bay * BAY_W
        const w = BAY_W - 6
        const entry = bySlot.get(slotKey({ run, bay, level }))
        const item = entry?.item
        const overflow = item
          ? Math.max(0, packsOf(item.quantity, item.packQuantity) - packGrid(entry.slot, item.packType).capacity)
          : 0
        list.push({
          center: at(run, s0 + BAY_W / 2, D + 1.3, z + BOARD / 2),
          w,
          h: BOARD * 0.92,
          angle: faceAngle(run),
          text: item?.name ?? '',
          tone: item ? toneOf(item) : null,
          badge: overflow ? `+${overflow}` : '',
          aspect: w / BOARD,
        })
      })
    // Sign faces, e.g. "Strips · 12".
    for (const sign of signs) {
      const w = sign.s1 - sign.s0 - 8
      list.push({
        center: at(run, (sign.s0 + sign.s1) / 2, D + 4.6, SHELF_TOP + 18),
        w,
        h: 18,
        angle: faceAngle(run),
        text: sign.label,
        tone: null,
        badge: '',
        aspect: w / 18,
        sign: true,
      })
    }
    return list
  }, [run, bays, bySlot, signs])

  // Items animating a stock change are drawn one by one; the rest in batches.
  const movingKey = entries
    .filter((e) => pulses[e.item.id])
    .map((e) => e.item.id)
    .join('|')
  const settled = useMemo(() => {
    const moving = new Set(movingKey.split('|'))
    return entries.filter((e) => !moving.has(e.item.id))
  }, [entries, movingKey])

  // Pointer → shelf: one invisible surface over the run's front; the hit point says which shelf.
  const slotAt = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    const s = (run.axis === 'x' ? e.point.x : e.point.z) / K
    const z = e.point.y / K
    const bay = Math.floor((s - run.s0) / BAY_W)
    if (bay < 0 || bay >= bays || z < LEVELS[0] || z > SHELF_TOP) return undefined
    const level = LEVELS.findLastIndex((l) => z >= l)
    return bySlot.get(slotKey({ run, bay, level }))
  }
  const leave = () => {
    if (hovered.current) events.onOut(hovered.current)
    hovered.current = null
    document.body.style.cursor = ''
  }
  const pickCenter = v3(at(run, (run.s0 + run.s1) / 2, D + 2.5, SHELF_TOP / 2))

  const content = (
    <>
      <MergedBlocks blocks={boards} />
      <RunTags tags={tags} />
      <RunPacks run={run} entries={settled} farZoom={fitZoomFor(size, 600, 480) * 0.7} delay={order * 0.06} />
      {entries
        .filter((e) => pulses[e.item.id])
        .map((e) => (
          <SlotPacks
            key={`${e.item.id}-${pulses[e.item.id].key}`}
            slot={e.slot}
            item={e.item}
            pulse={pulses[e.item.id]}
          />
        ))}
    </>
  )

  return (
    <group>
      <mesh
        position={pickCenter}
        rotation={[0, faceAngle(run), 0]}
        material={hiddenMaterial()}
        onPointerMove={(e) => {
          // A cut-away row lets the pointer through to what is behind it.
          if (cutAmount.current > 0.5) return leave()
          e.stopPropagation()
          const hit = slotAt(e)
          const id = hit?.item.id ?? null
          if (id === hovered.current) return
          leave()
          hovered.current = id
          if (id) {
            events.onOver(id)
            document.body.style.cursor = 'pointer'
          }
        }}
        onPointerOut={leave}
        onClick={(e) => {
          if (cutAmount.current > 0.5) return
          e.stopPropagation()
          const hit = slotAt(e)
          if (hit) events.onPick(hit)
        }}
      >
        <planeGeometry args={[(run.s1 - run.s0) * K, SHELF_TOP * K]} />
      </mesh>
      {free ? (
        <Cutaway run={run} room={room} amountRef={cutAmount}>
          <MergedBlocks blocks={blocks} />
          <group userData={{ cutHide: true }}>{content}</group>
        </Cutaway>
      ) : (
        <>
          <MergedBlocks blocks={blocks} />
          {content}
        </>
      )}
    </group>
  )
})

/**
 * A free-standing row that stands between the camera and what it is looking at drops to a low plinth
 * (like a cut-away wall), so rows never hide the shelves behind them. The overview shows every row in full.
 */
function Cutaway({
  run,
  room,
  amountRef,
  children,
}: {
  run: Run
  room: { X: number; Y: number }
  /** How far the row is cut away (0 standing … 1 cut), shared with the shelf's pointer handling. */
  amountRef: MutableRefObject<number>
  children: ReactNode
}) {
  const ref = useRef<THREE.Group>(null)
  const target = useMemo(() => new THREE.Vector3(), [])
  useFrame((state, dt) => {
    const g = ref.current
    const controls = state.controls as unknown as CameraControlsImpl | null
    if (!g || !controls) return
    controls.getTarget(target)
    const cam = state.camera
    // Overview (zoomed out): no cut-away.
    const zoomedIn = cam.zoom > fitZoomFor(state.size, room.X, room.Y) * 1.4
    const x0 = (run.s0 - 6) * K
    const x1 = (run.s1 + 6) * K
    const z0 = (run.base - ROW_BACK) * K
    const z1 = (run.base + D + 4) * K
    // The row being looked at (target on it or in the aisle just in front) never cuts away.
    const own = target.x > x0 && target.x < x1 && target.z > z0 - 0.05 && target.z < z1 + 0.35
    let blocks = false
    if (zoomedIn && !own) {
      // Walk from the floor towards the camera, from points across the middle of the view: the row blocks if
      // any of those lines of sight passes through it below its top, i.e. it hides shelves being looked at.
      const dir = new THREE.Vector3().subVectors(cam.position, target).normalize()
      const flat = Math.hypot(dir.x, dir.z) || 1
      const fx = dir.x / flat
      const fz = dir.z / flat
      const rise = dir.y / flat
      const ortho = cam as THREE.OrthographicCamera
      const halfWidth = ((ortho.right - ortho.left) / 2 / cam.zoom) * 0.7
      for (let o = -halfWidth; o <= halfWidth + 1e-6 && !blocks; o += Math.max(0.25, halfWidth / 4)) {
        const ox = target.x - fz * o
        const oz = target.z + fx * o
        for (let t = 0.05; t < 8 && !blocks; t += 0.1) {
          if (0.2 + rise * t > (SHELF_TOP + 30) * K) break
          const x = ox + fx * t
          const z = oz + fz * t
          blocks = x > x0 && x < x1 && z > z0 && z < z1
        }
      }
    }
    const goal = blocks ? 1 : 0
    if (Math.abs(amountRef.current - goal) < 0.001) return
    amountRef.current +=
      Math.sign(goal - amountRef.current) * Math.min(Math.abs(goal - amountRef.current), step(dt) * 4)
    g.scale.y = 1 - 0.88 * amountRef.current
    // Packs, labels and signs are hidden once the row is mostly cut; the low plinth stays.
    g.traverse((child) => {
      if (child.userData.cutHide) child.visible = amountRef.current < 0.5
    })
    state.invalidate()
  })
  return <group ref={ref}>{children}</group>
}

/** Glow on the back panel of a section: blue while hovered, green/red when stock moved. */
function SlotGlow({
  slot,
  color,
  pulseKey,
  delay = 0,
}: {
  slot: Slot
  color: string
  pulseKey?: number
  delay?: number
}) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null)
  const invalidate = useThree((s) => s.invalidate)
  const elapsed = useRef(-delay)
  useFrame((_, dt) => {
    const mat = matRef.current
    if (!mat || !pulseKey || elapsed.current > 2.2) return
    elapsed.current += step(dt)
    const t = elapsed.current
    if (t < 0) {
      invalidate()
      return
    }
    // Two soft flashes, then fade.
    mat.opacity = 0.45 * Math.max(0, Math.sin((t / 2.2) * Math.PI * 2.5)) * (1 - t / 2.4)
    invalidate()
  })
  const z0 = LEVELS[slot.level] + BOARD
  const a = at(slot.run, slot.s0 + 2, 1.2, z0)
  const b = at(slot.run, slot.s1 - 2, 1.2, z0 + LEVEL_GAP - BOARD - 2)
  const center = v3([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  return (
    <mesh position={center} rotation={[0, faceAngle(slot.run), 0]}>
      <planeGeometry args={[(slot.s1 - slot.s0 - 4) * K, (LEVEL_GAP - BOARD - 2) * K]} />
      <meshBasicMaterial ref={matRef} color={color} transparent opacity={pulseKey ? 0 : 0.18} depthWrite={false} />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */
/* The room                                                            */
/* ------------------------------------------------------------------ */

/** Evenly spaced cross positions along a wall, about one per 5 m. */
const crossSpots = (length: number) => {
  const n = Math.max(1, Math.round(length / 480))
  return Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * length)
}

function Room({ X, Y }: { X: number; Y: number }) {
  const floor = useMemo(() => new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.9 }), [])
  useEffect(() => () => floor.dispose(), [floor])
  const fascia = standard('#cfe7fa', { emissive: '#a9d6f7', emissiveIntensity: 0.45 })
  const glass = standard('#dbeafe', { transparent: true, opacity: 0.28, roughness: 0.1, depthWrite: false })
  return (
    <group>
      {/* Floor */}
      <Block a={[0, 0, -8]} b={[X, Y, 0]} color="#d4d9de" />
      <mesh position={v3([X / 2, Y / 2, 0.2])} rotation={[-Math.PI / 2, 0, 0]} material={floor}>
        <planeGeometry args={[X * K, Y * K]} />
      </mesh>
      {/* Walls and corner */}
      <Block a={[-T, -T, 0]} b={[X, 0, H]} color="#f4f6f9" />
      <Block a={[-T, 0, 0]} b={[0, Y, H]} color="#eef2f6" />
      <Block a={[-T, -T, 0]} b={[22, 22, H + 4]} color="#e6ebf0" />
      {/* Lit fascia with crosses */}
      <Block a={[22, 0, H - 34]} b={[X, 1.5, H - 6]} material={fascia} />
      <Block a={[0, 22, H - 34]} b={[1.5, Y, H - 6]} material={fascia} />
      {/* One cross per ~5 m of wall */}
      {crossSpots(X).map((at_, i) => (
        <Cross key={`r${i}`} wall={RIGHT} s={at_ + 13} d={1.5} z={H - 20} />
      ))}
      {crossSpots(Y).map((at_, i) => (
        <Cross key={`l${i}`} wall={LEFT} s={at_ - 13} d={1.5} z={H - 20} />
      ))}
      {/* End panels with signs */}
      <Block a={[X - 60, 0, 0]} b={[X - 6, 56, H - 4]} color="#ffffff" />
      <Block a={[X - 50, 56, H - 64]} b={[X - 16, 57, H - 28]} color="#dbeafe" />
      <Cross wall={RIGHT} s={X - 33} d={57} z={H - 46} size={22} />
      <Block a={[0, Y - 60, 0]} b={[56, Y - 6, H - 4]} color="#ffffff" />
      <Block a={[56, Y - 50, H - 64]} b={[57, Y - 16, H - 28]} color="#dbeafe" />
      <Cross wall={LEFT} s={Y - 33} d={57} z={H - 46} size={22} />
      {/* Glass display counter at the front, clear of the aisles */}
      {(
        [
          [X - 330, Y - 120, X - 150, Y - 72],
          [X - 198, Y - 190, X - 150, Y - 120],
        ] as const
      ).map(([x0, y0, x1, y1]) => (
        <group key={`${x0}-${y0}`}>
          <Block a={[x0, y0, 0]} b={[x1, y1, 28]} color="#d5dbe2" />
          <Block a={[x0 + 3, y0 + 3, 50]} b={[x1 - 3, y1 - 3, 51.5]} color="#f8fafc" />
          <Block a={[x0, y0, 28]} b={[x1, y1, 74]} material={glass} />
        </group>
      ))}
    </group>
  )
}

/** Isometric camera with limits; exposes zoom / reset / fly-to for the HTML controls. */
function Rig({ apiRef, X, Y }: { apiRef: MutableRefObject<RigApi | null>; X: number; Y: number }) {
  const controls = useRef<CameraControlsImpl>(null)
  const size = useThree((s) => s.size)
  // The orthographic camera becomes the default after the controls first mount; fit again when it does.
  const camera = useThree((s) => s.camera)
  // Zoom that fits the whole room in the canvas.
  const fitZoom = fitZoomFor(size, X, Y)
  // Close-up zoom levels stay the same however big the room gets.
  const baseZoom = fitZoomFor(size, 600, 480)
  const home = useMemo(() => new THREE.Vector3(X * 0.45 * K, 0.85, Y * 0.45 * K), [X, Y])
  const d = CAM_DIST / Math.sqrt(3)

  useEffect(() => {
    const c = controls.current
    if (!c) return
    c.minZoom = fitZoom * 0.85
    c.maxZoom = baseZoom * 8
    void c.setLookAt(home.x + d, home.y + d, home.z + d, home.x, home.y, home.z, false)
    void c.zoomTo(fitZoom, false)
    // Only on first fit and when the room or canvas changes size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitZoom, baseZoom, camera])

  useEffect(() => {
    apiRef.current = {
      zoomBy: (f) => void controls.current?.zoomTo(controls.current.camera.zoom * f, true),
      reset: () => {
        const c = controls.current
        if (!c) return
        void c.setLookAt(home.x + d, home.y + d, home.z + d, home.x, home.y, home.z, true)
        void c.zoomTo(fitZoom, true)
      },
      focus: (slot) => {
        const c = controls.current
        if (!c) return
        const target = new THREE.Vector3(...slotCenter(slot))
        const pos = target.clone().add(viewFrom(slot.run))
        void c.setLookAt(pos.x, pos.y, pos.z, target.x, target.y, target.z, true)
        void c.zoomTo(baseZoom * 3.4, true)
      },
      watch: (slots) => {
        const c = controls.current
        if (!c || !slots.length) return
        const animate = smooth()
        const run = slots[0].run
        // Spread over several runs: the overview shows them all.
        if (slots.some((sl) => sl.run !== run)) {
          void c.setLookAt(home.x + d, home.y + d, home.z + d, home.x, home.y, home.z, animate)
          void c.zoomTo(fitZoom, animate)
          return
        }
        const s0 = Math.min(...slots.map((sl) => sl.s0))
        const s1 = Math.max(...slots.map((sl) => sl.s1))
        const top = Math.max(...slots.map((sl) => LEVELS[sl.level])) + LEVEL_GAP
        // Aim between the shelves and the floor of the aisle, so the cart and the packs are both in view.
        const target = new THREE.Vector3(...v3(at(run, (s0 + s1) / 2, D + 30, top / 2)))
        const pos = target.clone().add(viewFrom(run))
        const spanW = (s1 - s0 + 160) * K
        const spanH = (top + 90) * K
        const zoom = THREE.MathUtils.clamp(
          Math.min(size.width / spanW, size.height / spanH),
          baseZoom * 1.5,
          baseZoom * 2.6,
        )
        void c.setLookAt(pos.x, pos.y, pos.z, target.x, target.y, target.z, animate)
        void c.zoomTo(zoom, animate)
      },
    }
    return () => {
      apiRef.current = null
    }
  }, [apiRef, fitZoom, baseZoom, home, size, d])

  return (
    <CameraControls
      ref={controls}
      makeDefault
      minPolarAngle={THREE.MathUtils.degToRad(20)}
      maxPolarAngle={THREE.MathUtils.degToRad(80)}
      minAzimuthAngle={THREE.MathUtils.degToRad(5)}
      maxAzimuthAngle={THREE.MathUtils.degToRad(85)}
      dollyToCursor
      smoothTime={0.35}
    />
  )
}

/* ------------------------------------------------------------------ */
/* Public component                                                    */
/* ------------------------------------------------------------------ */

const webglAvailable = (() => {
  let ok: boolean | null = null
  return () => {
    if (ok !== null) return ok
    try {
      const canvas = document.createElement('canvas')
      ok = !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
    } catch {
      ok = false
    }
    return ok
  }
})()

export default function PharmacyRoom3D({
  items,
  onSelect,
  fallback,
}: {
  items: CenterItem[]
  onSelect: (id: string) => void
  /** Shown when the browser cannot render WebGL. */
  fallback: ReactNode
}) {
  const pulses = useStockPulses(items, PULSE_MS)
  const api = useRef<RigApi | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const layout = useMemo(() => buildPharmacyLayout(items), [items])
  const { X, Y, placed } = layout
  const room = useMemo(() => ({ X, Y }), [X, Y])
  // Per-run lists, stable between renders so hovering does not redraw the shelves.
  const perRun = useMemo(
    () =>
      new Map(
        layout.runs.map((run) => [
          run.id,
          { entries: placed.filter((p) => p.slot.run === run), signs: layout.signs.filter((sg) => sg.run === run) },
        ]),
      ),
    [layout, placed],
  )
  const find = (id: string | null) => placed.find((p) => p.item.id === id)
  const hovered = find(hover)
  const picked = find(selected)
  const card = picked ?? hovered

  useEffect(() => () => disposeRoomAssets(), [])
  // This room animates stock movement itself, so the page-wide overlay stays out of the way.
  useEffect(() => claimStockMovementScene(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelected(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => () => void (document.body.style.cursor = ''), [])

  // Fly to wherever stock just moved, so the delivery cart and the shelf are in view.
  // Every change from one refetch shares the newest pulse key.
  const latestPulse = Math.max(0, ...Object.values(pulses).map((p) => p.key))
  const movedSlots = placed.filter((p) => latestPulse > 0 && pulses[p.item.id]?.key === latestPulse).map((p) => p.slot)
  const movedKey = `${latestPulse}:${movedSlots.map(slotKey).join('|')}`
  useEffect(() => {
    if (latestPulse > 0) api.current?.watch(movedSlots)
    // movedKey captures movedSlots; fly once per batch of stock changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movedKey])

  const events = useMemo<ShelfEvents>(
    () => ({
      onOver: (id) => setHover(id),
      onOut: (id) => setHover((h) => (h === id ? null : h)),
      onPick: (p) => {
        setSelected(p.item.id)
        api.current?.focus(p.slot)
      },
    }),
    [],
  )

  if (!webglAvailable()) return <>{fallback}</>

  /** Frames a pack type's columns (the run holding most of them). */
  const showGroup = (g: Group) => {
    const counts = new Map<Run, number>()
    g.bays.forEach((b) => counts.set(b.run, (counts.get(b.run) ?? 0) + 1))
    const run = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    if (!run) return
    setSelected(null)
    api.current?.watch(
      g.bays
        .filter((b) => b.run === run)
        .map((b) => ({ run, bay: b.index, level: LEVELS.length - 1, s0: b.s0, s1: b.s1 })),
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Pack-type shortcuts */}
      <div role="group" aria-label="Go to a pack type" className="flex gap-1.5 overflow-x-auto pb-1">
        {layout.groups.map((g) => (
          <button
            key={g.type}
            type="button"
            onClick={() => showGroup(g)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700 hover:border-[#005390] hover:text-[#005390]"
          >
            {g.label}
            <span className="rounded-full bg-gray-100 px-1.5 text-[10px] text-gray-500">{g.items.length}</span>
          </button>
        ))}
      </div>

      <div className="relative h-[440px] w-full overflow-hidden rounded-xl bg-gradient-to-b from-slate-50 to-white sm:h-[560px]">
        <Canvas
          frameloop="demand"
          dpr={[1, 2]}
          flat
          gl={{ antialias: true }}
          onPointerMissed={() => setSelected(null)}
          aria-hidden
        >
          <OrthographicCamera makeDefault position={[80, 70, 80]} zoom={60} near={0.1} far={1000} />
          <ambientLight intensity={0.75} />
          <hemisphereLight args={['#ffffff', '#94a3b8', 0.7]} />
          <directionalLight position={[6, 9, 4]} intensity={1.5} />
          <directionalLight position={[-3, 5, 8]} intensity={0.5} />
          <Rig apiRef={api} X={X} Y={Y} />
          <Room X={X} Y={Y} />
          {layout.runs.map((run, i) => (
            <Shelving
              key={run.id}
              run={run}
              entries={perRun.get(run.id)!.entries}
              pulses={pulses}
              signs={perRun.get(run.id)!.signs}
              room={room}
              events={events}
              order={i}
            />
          ))}

          {/* Glows, carts and chips only for items that are moving, hovered or selected */}
          {placed.map(({ slot, item }) => {
            const pulse = pulses[item.id]
            if (!pulse && hover !== item.id && selected !== item.id) return null
            return (
              <group key={item.id}>
                {pulse && (
                  <SlotGlow
                    key={pulse.key}
                    slot={slot}
                    color={pulse.delta > 0 ? '#10b981' : '#f43f5e'}
                    pulseKey={pulse.key}
                    delay={ARRIVE}
                  />
                )}
                {pulse && (
                  <DeliveryCart key={`cart-${pulse.key}`} slot={slot} item={item} pulse={pulse} roomX={X} roomY={Y} />
                )}
                {!pulse && (hover === item.id || selected === item.id) && <SlotGlow slot={slot} color="#005390" />}
                {pulse && (
                  <Html
                    position={v3(at(slot.run, (slot.s0 + slot.s1) / 2, D / 2, LEVELS[slot.level] + LEVEL_GAP))}
                    center
                    zIndexRange={[20, 10]}
                  >
                    <span
                      className={`pointer-events-none animate-in fade-in slide-in-from-bottom-2 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold text-white shadow ${pulse.delta > 0 ? 'bg-emerald-600' : 'bg-rose-600'}`}
                    >
                      {pulse.delta > 0 ? '+' : '−'}
                      {packsOf(Math.abs(pulse.delta), item.packQuantity)} {item.packType}
                      {packsOf(Math.abs(pulse.delta), item.packQuantity) === 1 ? '' : 's'}
                    </span>
                  </Html>
                )}
              </group>
            )
          })}

          {card && (
            <Html
              position={v3(
                at(card.slot.run, (card.slot.s0 + card.slot.s1) / 2, D, LEVELS[card.slot.level] + LEVEL_GAP + 4),
              )}
              center
              zIndexRange={[30, 20]}
              style={{ transform: 'translateY(-50%)' }}
            >
              <ItemCard
                item={card.item}
                pinned={!!picked}
                onOpen={() => onSelect(card.item.id)}
                onClose={() => setSelected(null)}
              />
            </Html>
          )}
        </Canvas>

        {/* Controls */}
        <div className="absolute left-3 top-3 z-10 w-60 max-w-[calc(100%-7rem)]">
          <Combobox
            items={placed.map((p) => p.item)}
            value={picked?.item ?? null}
            itemToStringLabel={(item: CenterItem) => item.name}
            isItemEqualToValue={(a: CenterItem, b: CenterItem) => a.id === b.id}
            onValueChange={(item: CenterItem | null) => {
              const p = item && find(item.id)
              if (p) events.onPick(p)
            }}
          >
            <ComboboxInput
              aria-label="Find an item on the shelves"
              placeholder="Find item…"
              className="h-9 w-full bg-white/95 text-xs shadow-sm"
            />
            <ComboboxContent>
              <ComboboxEmpty>No matching item.</ComboboxEmpty>
              <ComboboxList>
                {(item: CenterItem) => (
                  <ComboboxItem key={item.id} value={item}>
                    <span className="flex-1 truncate">{item.name}</span>
                    <span className="shrink-0 text-xs text-gray-400">{item.stockDisplay}</span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </div>
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
          <Button
            size="icon"
            variant="outline"
            className="size-9 bg-white/95 shadow-sm"
            aria-label="Zoom in"
            onClick={() => api.current?.zoomBy(1.4)}
          >
            <Plus />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="size-9 bg-white/95 shadow-sm"
            aria-label="Zoom out"
            onClick={() => api.current?.zoomBy(1 / 1.4)}
          >
            <Minus />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="size-9 bg-white/95 shadow-sm"
            aria-label="Reset view"
            onClick={() => {
              setSelected(null)
              api.current?.reset()
            }}
          >
            <RotateCcw />
          </Button>
        </div>
        <p className="pointer-events-none absolute bottom-2 left-3 z-10 rounded-md bg-white/80 px-2 py-1 text-[11px] text-gray-500">
          Drag to rotate · Scroll to zoom · Right-drag to pan · Click a shelf to focus
        </p>

        {/* Keyboard / screen-reader access to every item */}
        <ul className="sr-only">
          {placed.map((p) => (
            <li key={p.item.id}>
              <button type="button" onClick={() => onSelect(p.item.id)}>
                {p.item.name} ({p.item.packType}): {p.item.stockDisplay}, {toneLabel[toneOf(p.item)]}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function ItemCard({
  item,
  pinned,
  onOpen,
  onClose,
}: {
  item: CenterItem
  pinned: boolean
  onOpen: () => void
  onClose: () => void
}) {
  const tone = toneOf(item)
  return (
    <div
      className={`min-w-44 rounded-xl border border-gray-200 bg-white px-3 py-2 shadow-lg ${pinned ? '' : 'pointer-events-none'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="whitespace-nowrap text-xs font-bold text-gray-900">{item.name}</p>
        {pinned && (
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="-mr-1 -mt-0.5 rounded p-0.5 text-gray-400 hover:text-gray-700"
          >
            <Close className="size-3.5" />
          </button>
        )}
      </div>
      <p className="whitespace-nowrap text-[11px] text-gray-600">
        {item.stockDisplay}
        <span className="ml-1.5 font-semibold" style={{ color: tagText[tone] }}>
          {toneLabel[tone]}
        </span>
      </p>
      {pinned && (
        <Button size="sm" className="mt-2 h-7 w-full bg-[#005390] text-xs hover:bg-[#004170]" onClick={onOpen}>
          View details
        </Button>
      )}
    </div>
  )
}
