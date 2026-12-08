import * as THREE from 'three'
import { tagFill, tagText, type Tone } from './shelfLayout'

/** Room units (cm) → three.js units (m). Room x → three x, room y → three z, room z (up) → three y. */
export const K = 0.01
export type P3 = [number, number, number]
export const v3 = ([x, y, z]: P3): [number, number, number] => [x * K, z * K, y * K]

/* Shared GPU resources are cached and freed together when the 3D room unmounts. */
const disposables = new Set<{ dispose: () => void }>()
const cache = new Map<string, unknown>()
function cached<T extends { dispose: () => void }>(key: string, make: () => T): T {
  let value = cache.get(key) as T | undefined
  if (!value) {
    value = make()
    cache.set(key, value)
    disposables.add(value)
  }
  return value
}
export function disposeRoomAssets() {
  disposables.forEach((d) => d.dispose())
  disposables.clear()
  cache.clear()
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Speckled terrazzo tiles. */
export const floorTexture = () =>
  cached('floor', () => {
    const t = canvasTexture(512, 512, (ctx) => {
      ctx.fillStyle = '#eceff2'
      ctx.fillRect(0, 0, 512, 512)
      const specks = ['#b8c0c8', '#9aa5b1', '#c7cdd3', '#a3adb7']
      // Deterministic speckle so the floor never "shimmers" between renders.
      let seed = 7
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = specks[i % specks.length]
        ctx.beginPath()
        ctx.arc(rnd() * 512, rnd() * 512, 0.8 + rnd() * 1.6, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'
      ctx.lineWidth = 3
      for (const p of [0, 256]) {
        ctx.beginPath()
        ctx.moveTo(p, 0)
        ctx.lineTo(p, 512)
        ctx.moveTo(0, p)
        ctx.lineTo(512, p)
        ctx.stroke()
      }
    })
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(4, 4)
    return t
  })

/** Foil blister card with a grid of tablets. */
export const blisterTexture = (cols: number, rows: number, body: string, light: string) =>
  cached(`blister-${cols}-${rows}-${body}`, () =>
    canvasTexture(cols * 64, rows * 64, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, cols * 64, rows * 64)
      g.addColorStop(0, '#f1f5f9')
      g.addColorStop(1, '#cbd5e1')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, cols * 64, rows * 64)
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < rows; r++) {
          ctx.beginPath()
          ctx.ellipse(c * 64 + 32, r * 64 + 32, 21, 17, 0, 0, Math.PI * 2)
          ctx.fillStyle = light
          ctx.fill()
          ctx.lineWidth = 4
          ctx.strokeStyle = body
          ctx.stroke()
          ctx.beginPath()
          ctx.ellipse(c * 64 + 25, r * 64 + 26, 6, 4, -0.4, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(255,255,255,0.7)'
          ctx.fill()
        }
    }),
  )

const LABEL_H = 48
/** Draws a shelf-edge name tag (tone colour, dot, name, optional "+N" pill) into a box of the canvas. */
function drawLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  text: string,
  tone: Tone | null,
  badge: string,
  sign: boolean,
) {
  const height = LABEL_H
  ctx.save()
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.rect(0, 0, width, height)
  ctx.clip()
  if (sign) {
    // Pack-type sign: white bold capitals on the brand blue.
    ctx.fillStyle = '#005390'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#ffffff'
    ctx.font = '800 26px system-ui, -apple-system, "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let label = text.toUpperCase()
    while (label.length > 1 && ctx.measureText(label).width > width - 20) label = label.slice(0, -1)
    ctx.fillText(label, width / 2, height / 2 + 2)
    ctx.restore()
    return
  }
  ctx.fillStyle = tone ? tagFill[tone] : '#eef2f6'
  ctx.fillRect(0, 0, width, height)
  if (tone && text) {
    ctx.fillStyle = tagText[tone]
    ctx.beginPath()
    ctx.arc(16, height / 2, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = '700 28px system-ui, -apple-system, "Segoe UI", sans-serif'
    ctx.textBaseline = 'middle'
    let badgeWidth = 0
    if (badge) {
      // Dark pill at the right end, e.g. "+18" packs that do not fit on the shelf.
      badgeWidth = ctx.measureText(badge).width + 20
      ctx.fillStyle = '#1e293b'
      ctx.beginPath()
      ctx.roundRect(width - badgeWidth - 4, 6, badgeWidth, height - 12, (height - 12) / 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.fillText(badge, width - badgeWidth + 6, height / 2 + 1)
      ctx.fillStyle = tagText[tone]
    }
    let label = text
    while (label.length > 1 && ctx.measureText(label).width > width - 40 - badgeWidth) label = label.slice(0, -1)
    if (label !== text) label = `${label.slice(0, -1)}…`
    ctx.fillText(label, 30, height / 2 + 1)
  }
  ctx.restore()
}

export type LabelSpec = {
  text: string
  tone: Tone | null
  badge: string
  aspect: number
  /** Draw as a pack-type sign instead of a shelf tag. */
  sign?: boolean
}
/** UV rectangle of one label inside an atlas. */
export type UvRect = { u0: number; v0: number; u1: number; v1: number }
const ATLAS_W = 4096
/** Most labels one atlas holds; callers split longer lists. */
export const ATLAS_MAX = 600

/**
 * All the name tags of one shelf run drawn into a single texture, so they render as one mesh.
 * Not cached: disposed by its owner.
 */
export function labelAtlas(labels: LabelSpec[]) {
  const widths = labels.map((l) => Math.min(ATLAS_W, Math.max(64, Math.round(LABEL_H * l.aspect))))
  const spots: { x: number; y: number }[] = []
  let x = 0
  let y = 0
  for (const w of widths) {
    if (x + w > ATLAS_W) {
      x = 0
      y += LABEL_H
    }
    spots.push({ x, y })
    x += w
  }
  const height = y + LABEL_H
  const texture = canvasTexture(ATLAS_W, height, (ctx) =>
    labels.forEach((l, i) => drawLabel(ctx, spots[i].x, spots[i].y, widths[i], l.text, l.tone, l.badge, !!l.sign)),
  )
  const rects: UvRect[] = spots.map((sp, i) => ({
    u0: sp.x / ATLAS_W,
    u1: (sp.x + widths[i]) / ATLAS_W,
    v0: 1 - (sp.y + LABEL_H) / height,
    v1: 1 - sp.y / height,
  }))
  return { texture, rects }
}

/** Material that is never drawn but still receives pointer events (pick surfaces). */
export const hiddenMaterial = () => cached('hidden', () => new THREE.MeshBasicMaterial({ visible: false }))
/** Plain material for simplified (far-away) packs; instance colours tint it. */
export const plainMaterial = () => cached('plain', () => new THREE.MeshStandardMaterial({ roughness: 0.7 }))

export const standard = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  cached(
    `mat-${color}-${JSON.stringify(extra)}`,
    () => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra }),
  )
export const textured = (key: string, map: THREE.Texture) =>
  cached(`tex-${key}`, () => new THREE.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0.1 }))

export const geometry = {
  box: (w: number, h: number, d: number) => cached(`box-${w}-${h}-${d}`, () => new THREE.BoxGeometry(w, h, d)),
  cyl: (rt: number, rb: number, h: number) =>
    cached(`cyl-${rt}-${rb}-${h}`, () => new THREE.CylinderGeometry(rt, rb, h, 20)),
  plane: (w: number, h: number) => cached(`plane-${w}-${h}`, () => new THREE.PlaneGeometry(w, h)),
  sphere: (r: number) => cached(`sphere-${r}`, () => new THREE.SphereGeometry(r, 18, 14)),
}
