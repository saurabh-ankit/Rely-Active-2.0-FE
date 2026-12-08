import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Placed, Run } from './pharmacyLayout'
import { colorFor, packsOf } from './shelfLayout'
import { ATLAS_MAX, K, labelAtlas, plainMaterial, standard, v3, type LabelSpec, type P3 } from './room3dAssets'
import { faceAngle, packGrid, packParts, packSpot, partKey, partMatrix, type Part } from './room3dShelf'

/*
 * Batched drawing for the 3D pharmacy room. Each shelf run draws its frame, its name tags and its packs in a
 * handful of draw calls instead of one per board, tag and pack.
 */

const noRaycast = () => {}

/* ------------------------------------------------------------------ */
/* Shelf frame: all boxes merged into one mesh, coloured per vertex     */
/* ------------------------------------------------------------------ */

export type BlockSpec = { a: P3; b: P3; color: string }

export function MergedBlocks({ blocks }: { blocks: BlockSpec[] }) {
  const geometry = useMemo(() => {
    const color = new THREE.Color()
    const geos = blocks.map(({ a, b, color: hex }) => {
      const geo = new THREE.BoxGeometry(Math.abs(b[0] - a[0]) * K, Math.abs(b[2] - a[2]) * K, Math.abs(b[1] - a[1]) * K)
      geo.translate(...v3([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]))
      // Vertex colours are linear, like material colours after conversion.
      color.set(hex)
      const n = geo.attributes.position.count
      const rgb = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) rgb.set([color.r, color.g, color.b], i * 3)
      geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
      return geo
    })
    const merged = geos.length ? mergeGeometries(geos) : null
    geos.forEach((g) => g.dispose())
    return merged
  }, [blocks])
  useEffect(() => () => geometry?.dispose(), [geometry])
  return geometry ? <mesh geometry={geometry} material={standard('#ffffff', { vertexColors: true })} /> : null
}

/* ------------------------------------------------------------------ */
/* Name tags: one texture atlas and one mesh per run                   */
/* ------------------------------------------------------------------ */

/** A tag: centre (room units), size (room units), facing angle and what it says. */
export type TagSpec = LabelSpec & { center: P3; w: number; h: number; angle: number }

function TagChunk({ tags }: { tags: TagSpec[] }) {
  const { geometry, texture } = useMemo(() => {
    const { texture, rects } = labelAtlas(tags)
    const positions: number[] = []
    const uvs: number[] = []
    const index: number[] = []
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const corner = new THREE.Vector3()
    tags.forEach((t, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.angle)
      m.compose(new THREE.Vector3(...v3(t.center)), q, new THREE.Vector3(1, 1, 1))
      const hw = (t.w * K) / 2
      const hh = (t.h * K) / 2
      const r = rects[i]
      // Top-left, bottom-left, top-right, bottom-right.
      for (const [x, y, u, v] of [
        [-hw, hh, r.u0, r.v1],
        [-hw, -hh, r.u0, r.v0],
        [hw, hh, r.u1, r.v1],
        [hw, -hh, r.u1, r.v0],
      ]) {
        corner.set(x, y, 0).applyMatrix4(m)
        positions.push(corner.x, corner.y, corner.z)
        uvs.push(u, v)
      }
      const o = i * 4
      index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(index)
    geometry.computeBoundingSphere()
    return { geometry, texture }
  }, [tags])
  useEffect(
    () => () => {
      geometry.dispose()
      texture.dispose()
    },
    [geometry, texture],
  )
  return (
    <mesh geometry={geometry} raycast={noRaycast}>
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  )
}

export function RunTags({ tags }: { tags: TagSpec[] }) {
  const chunks = useMemo(() => {
    const out: TagSpec[][] = []
    for (let i = 0; i < tags.length; i += ATLAS_MAX) out.push(tags.slice(i, i + ATLAS_MAX))
    return out
  }, [tags])
  return (
    <>
      {chunks.map((chunk, i) => (
        <TagChunk key={i} tags={chunk} />
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Packs: instanced per part, with a simple far-away version           */
/* ------------------------------------------------------------------ */

function Instanced({
  geometry,
  material,
  matrices,
  colors,
}: {
  geometry: THREE.BufferGeometry
  material: THREE.Material | THREE.Material[]
  matrices: THREE.Matrix4[]
  colors?: THREE.Color[]
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    colors?.forEach((c, i) => mesh.setColorAt(i, c))
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    // Frustum culling uses the bounds of all instances.
    mesh.computeBoundingSphere()
  }, [matrices, colors])
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} raycast={noRaycast} />
}

const unitBox = new THREE.BoxGeometry(1, 1, 1)

/**
 * Every pack on a run's shelves, batched. Close up they are the full pack models; zoomed far out each pack is a
 * single coloured block. The packs rise into place when the room first opens.
 */
export function RunPacks({
  run,
  entries,
  farZoom,
  delay,
}: {
  run: Run
  entries: Placed[]
  /** Below this camera zoom, packs draw as simple blocks. */
  farZoom: number
  delay: number
}) {
  const detail = useRef<THREE.Group>(null)
  const simple = useRef<THREE.Group>(null)
  const root = useRef<THREE.Group>(null)
  const clock = useRef(-delay)
  const invalidate = useThree((s) => s.invalidate)

  const { batches, blocks } = useMemo(() => {
    const groups = new Map<string, { part: Part; matrices: THREE.Matrix4[]; colors?: THREE.Color[] }>()
    const white = standard('#ffffff')
    const tints = new Map<string, THREE.Color>()
    const tintOf = (hex: string) => tints.get(hex) ?? tints.set(hex, new THREE.Color(hex)).get(hex)!
    const blockMatrices: THREE.Matrix4[] = []
    const blockColors: THREE.Color[] = []
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), faceAngle(run))
    const one = new THREE.Vector3(1, 1, 1)
    for (const { slot, item } of entries) {
      const grid = packGrid(slot, item.packType)
      const units = Math.min(grid.capacity, packsOf(item.quantity, item.packQuantity))
      if (!units) continue
      // Item-coloured parts are drawn white and tinted per copy, so every item shares the same batches.
      const parts = packParts(item.packType, item.name).map((p) => (p.tint ? { ...p, material: white } : p))
      const local = parts.map((p) => partMatrix(p))
      const { f } = grid
      const shape = new THREE.Matrix4().compose(
        new THREE.Vector3(0, (f.h * K) / 2, 0),
        new THREE.Quaternion(),
        new THREE.Vector3(f.w * K * 0.8, f.h * K * 0.9, Math.min(f.d, 12) * K * 0.8),
      )
      const color = tintOf(colorFor(item.name).body)
      for (let i = 0; i < units; i++) {
        const base = new THREE.Matrix4().compose(new THREE.Vector3(...v3(packSpot(slot, grid, i, units))), q, one)
        parts.forEach((part, j) => {
          const key = partKey(part)
          const group = groups.get(key) ?? { part, matrices: [], colors: part.tint ? [] : undefined }
          group.matrices.push(base.clone().multiply(local[j]))
          if (part.tint) group.colors?.push(tintOf(part.tint))
          groups.set(key, group)
        })
        blockMatrices.push(base.clone().multiply(shape))
        blockColors.push(color)
      }
    }
    return { batches: [...groups.entries()], blocks: { matrices: blockMatrices, colors: blockColors } }
  }, [run, entries])

  useFrame((state, dt) => {
    // Level of detail by zoom.
    const far = state.camera.zoom < farZoom
    if (detail.current && simple.current && detail.current.visible === far) {
      detail.current.visible = !far
      simple.current.visible = far
      invalidate()
    }
    // Rise into place on first open.
    const g = root.current
    if (!g || clock.current > 0.5) return
    clock.current += Math.min(dt, 1 / 20)
    const t = Math.max(0, Math.min(1, clock.current / 0.5))
    g.scale.y = Math.max(0.001, 1 - Math.pow(1 - t, 3))
    invalidate()
  })

  return (
    <group ref={root} scale={[1, 0.001, 1]}>
      <group ref={detail}>
        {batches.map(([key, { part, matrices, colors }]) => (
          <Instanced
            key={`${key}-${matrices.length}`}
            geometry={part.geometry}
            material={part.material}
            matrices={matrices}
            colors={colors}
          />
        ))}
      </group>
      <group ref={simple} visible={false}>
        {blocks.matrices.length > 0 && (
          <Instanced
            key={blocks.matrices.length}
            geometry={unitBox}
            material={plainMaterial()}
            matrices={blocks.matrices}
            colors={blocks.colors}
          />
        )}
      </group>
    </group>
  )
}
