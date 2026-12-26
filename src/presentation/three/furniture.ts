import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { buildCabinet, type CabinetSpec, type PartRole } from '@/domain/cabinet'
import type { Asset, Material, Shape } from '@/domain/catalog'
import { noteSoftBoxes, softBox } from './outline'
import { boxGeometry, paint, surface } from './surfaces'

/** Size in metres, the main material and the plain colour behind it. */
interface Kit {
  w: number
  d: number
  h: number
  main: THREE.Material
  color: string
}

const WOOD = () => paint('#8a6242', { roughness: 0.6 })
const METAL = () => paint('#2b2e33', { roughness: 0.4, metalness: 0.6 })
const CHROME = () => paint('#c9ccd0', { roughness: 0.25, metalness: 0.9 })
const CERAMIC = () => paint('#f6f6f3', { roughness: 0.2 })
const GLOW = () => paint('#fff3d6', { emissive: '#ffd998' })

class Builder {
  private readonly group = new THREE.Group()
  /** One mesh per material: a chair of nine parts costs the GPU two draw calls. */
  finish(): THREE.Group {
    const parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
    const soft = new Map<THREE.Material, number[]>()
    for (const mesh of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      mesh.updateMatrix()
      const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
      soft.set(mesh.material, [...(soft.get(mesh.material) ?? []), ...softBox(mesh)])
      parts.set(mesh.material, [...(parts.get(mesh.material) ?? []), flat.applyMatrix4(mesh.matrix)])
    }
    const merged = new THREE.Group()
    for (const [material, geometries] of parts) {
      const geometry = mergeGeometries(geometries)
      noteSoftBoxes(geometry, soft.get(material)!)
      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = mesh.receiveShadow = true
      merged.add(mesh)
    }
    return merged
  }
  private put(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    this.group.add(mesh)
    return mesh
  }
  /** x and z are the middle, y is the underside. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) {
    return this.put(boxGeometry(w, h, d), material, x, y + h / 2, z)
  }
  soft(w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, radius = 0.05) {
    return this.put(new RoundedBoxGeometry(w, h, d, 4, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), material, x, y + h / 2, z)
  }
  tube(top: number, bottom: number, h: number, x: number, y: number, z: number, material: THREE.Material, open = false) {
    return this.put(new THREE.CylinderGeometry(top, bottom, h, 28, 1, open), material, x, y + h / 2, z)
  }
  ball(r: number, x: number, y: number, z: number, material: THREE.Material) {
    return this.put(new THREE.IcosahedronGeometry(r, 3), material, x, y, z)
  }
  legs(w: number, d: number, h: number, inset: number, radius: number, material: THREE.Material) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.tube(radius, radius * 0.7, h, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), material)
  }
}

const couch = (seats: number) => (b: Builder, { w, d, h, main }: Kit) => {
  const arm = Math.min(0.18, w * 0.18)
  const seatY = 0.14
  const inner = w - 2 * arm
  b.legs(w, d, seatY, 0.09, 0.022, WOOD())
  b.soft(w, 0.2, d, 0, seatY, 0, main, 0.04)
  b.soft(w, h - seatY, 0.2, 0, seatY, -d / 2 + 0.1, main, 0.07)
  for (const s of [-1, 1]) b.soft(arm, h * 0.6, d - 0.02, s * (w / 2 - arm / 2), seatY, 0, main, 0.06)
  for (let i = 0; i < seats; i++) {
    const cw = inner / seats
    const x = -inner / 2 + cw * (i + 0.5)
    b.soft(cw - 0.01, 0.17, d - 0.24, x, seatY + 0.18, 0.1, main, 0.05)
    b.soft(cw - 0.03, h * 0.46, 0.17, x, seatY + 0.32, -d / 2 + 0.26, main, 0.07).rotation.x = -0.14
  }
}

const table = (b: Builder, { w, d, h, main }: Kit) => {
  b.soft(w, 0.035, d, 0, h - 0.035, 0, main, 0.012)
  b.box(w - 0.24, 0.06, d - 0.2, 0, h - 0.095, 0, main)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.055, h - 0.035, 0.055, sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.09), main)
}

const BUILD: Record<Exclude<Shape, 'model'>, (b: Builder, k: Kit) => void> = {
  sofa: (b, k) => couch(k.w > 1.9 ? 3 : 2)(b, k),
  armchair: couch(1),
  chair(b, { w, d, h, main }) {
    const seat = 0.44
    b.legs(w, d, seat, 0.05, 0.018, WOOD())
    b.soft(w, 0.05, d, 0, seat, 0, main, 0.02)
    for (const s of [-1, 1]) b.box(0.03, h - seat, 0.03, s * (w / 2 - 0.05), seat, -d / 2 + 0.04, WOOD())
    b.soft(w - 0.04, 0.2, 0.03, 0, h - 0.22, -d / 2 + 0.045, main, 0.012)
  },
  'office-chair'(b, { w, d, h, main }) {
    for (let i = 0; i < 5; i++) {
      const leg = b.box(w * 0.46, 0.03, 0.045, 0, 0.05, 0, METAL())
      const angle = (i * Math.PI * 2) / 5
      leg.rotation.y = angle
      leg.position.x = Math.cos(angle) * w * 0.23
      leg.position.z = -Math.sin(angle) * w * 0.23
      b.ball(0.028, Math.cos(angle) * w * 0.44, 0.028, -Math.sin(angle) * w * 0.44, METAL())
    }
    b.tube(0.025, 0.025, 0.36, 0, 0.08, 0, CHROME())
    b.soft(w * 0.78, 0.08, d * 0.76, 0, 0.44, 0.02, main, 0.035)
    b.soft(w * 0.7, h - 0.58, 0.055, 0, 0.58, -d * 0.36, main, 0.025).rotation.x = -0.1
    for (const s of [-1, 1]) {
      b.box(0.03, 0.2, 0.03, s * w * 0.42, 0.46, 0, METAL())
      b.soft(0.06, 0.03, d * 0.42, s * w * 0.42, 0.65, 0.02, METAL(), 0.012)
    }
  },
  stool(b, { w, d, h, main }) {
    b.legs(w, d, h - 0.04, 0.05, 0.016, METAL())
    b.tube(w * 0.47, w * 0.45, 0.05, 0, h - 0.05, 0, main)
    b.box(w - 0.1, 0.015, 0.015, 0, h * 0.3, d / 2 - 0.05, METAL())
  },
  table,
  desk(b, k) {
    b.soft(k.w, 0.03, k.d, 0, k.h - 0.03, 0, k.main, 0.01)
    for (const s of [-1, 1]) {
      b.box(0.04, k.h - 0.03, 0.04, s * (k.w / 2 - 0.05), 0, k.d / 2 - 0.06, METAL())
      b.box(0.04, k.h - 0.03, 0.04, s * (k.w / 2 - 0.05), 0, -k.d / 2 + 0.06, METAL())
    }
    b.box(k.w - 0.14, 0.22, 0.015, 0, k.h - 0.28, -k.d / 2 + 0.06, k.main)
  },
  'round-table'(b, { w, h, main }) {
    b.tube(w / 2, w / 2 - 0.015, 0.035, 0, h - 0.035, 0, main)
    b.tube(0.05, w * 0.27, h - 0.035, 0, 0, 0, main)
  },
  bed(b, { w, d, h, main }) {
    const linen = paint('#f3efe8', { roughness: 0.95 })
    b.soft(w, 0.24, d, 0, 0.06, 0, main, 0.02)
    b.soft(w, h, 0.08, 0, 0, -d / 2 + 0.04, main, 0.03)
    b.soft(w - 0.08, 0.24, d - 0.12, 0, 0.28, 0.03, linen, 0.06)
    b.soft(w - 0.05, 0.08, d * 0.6, 0, 0.47, d * 0.18, paint('#c9beb0', { roughness: 1 }), 0.035)
    const pillows = w > 1.3 ? 2 : 1
    for (let i = 0; i < pillows; i++) b.soft((w - 0.2) / pillows - 0.06, 0.13, 0.4, pillows === 1 ? 0 : (i - 0.5) * (w / 2 - 0.04), 0.49, -d / 2 + 0.36, linen, 0.06).rotation.x = 0.16
  },
  shelf(b, { w, d, h, main }) {
    const t = 0.025
    for (const s of [-1, 1]) b.box(t, h, d, s * (w / 2 - t / 2), 0, 0, main)
    const rows = Math.max(2, Math.round(h / 0.38))
    const books = ['#b5603a', '#35513f', '#d8cdbd', '#3d4248', '#c9a35b']
    for (let i = 0; i <= rows; i++) {
      const y = (i * (h - t)) / rows
      b.box(w - 2 * t, t, d, 0, y, 0, main)
      if (i === rows) break
      for (let k = 0; k < 6; k++) b.box(0.035, 0.18 + ((i + k) % 3) * 0.03, d * 0.65, -w / 2 + 0.08 + ((i * 3) % 4) * 0.12 + k * 0.042, y + t, 0, paint(books[(i + k) % 5]!, { roughness: 0.9 }))
    }
    b.box(w - 0.04, h, 0.008, 0, 0, -d / 2 + 0.004, main)
  },
  cabinet(b, { w, d, h, main }) {
    b.legs(w, d, 0.1, 0.06, 0.018, METAL())
    b.box(w, h - 0.1, d - 0.02, 0, 0.1, -0.01, main)
    const wide = w > h * 1.6
    const n = wide ? Math.max(2, Math.round(w / 0.6)) : 2
    for (let i = 0; i < n; i++) {
      if (wide) b.box(w / n - 0.008, h - 0.125, 0.018, -w / 2 + (w / n) * (i + 0.5), 0.112, d / 2 - 0.009, main)
      else {
        const fh = (h - 0.11) / n
        b.box(w - 0.02, fh - 0.01, 0.018, 0, 0.105 + i * fh, d / 2 - 0.009, main)
        b.box(0.1, 0.012, 0.018, 0, 0.105 + i * fh + fh * 0.7, d / 2 + 0.006, METAL())
      }
    }
  },
  pendant(b, { w, h, main }) {
    const shade = h * 0.32
    b.tube(0.05, 0.05, 0.02, 0, h - 0.02, 0, main)
    b.tube(0.005, 0.005, h - shade, 0, shade, 0, METAL())
    const cone = b.tube(0.05, w / 2, shade, 0, 0, 0, main, true)
    ;(cone.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide
    b.ball(0.055, 0, shade * 0.3, 0, GLOW())
  },
  'floor-lamp'(b, { w, h, main }) {
    b.tube(w * 0.34, w * 0.36, 0.025, 0, 0, 0, METAL())
    b.tube(0.011, 0.011, h - 0.2, 0, 0.02, 0, main)
    b.tube(w * 0.33, w * 0.48, 0.27, 0, h - 0.27, 0, GLOW())
  },
  downlight(b, { w, h }) {
    b.tube(w / 2, w / 2, h, 0, 0, 0, CERAMIC())
    b.tube(w * 0.36, w * 0.36, 0.004, 0, -0.003, 0, GLOW())
  },
  toilet(b, { w, d, h }) {
    b.soft(w, h * 0.95, d * 0.27, 0, 0, -d * 0.36, CERAMIC(), 0.04)
    const bowl = b.tube(w * 0.48, w * 0.33, 0.4, 0, 0, d * 0.1, CERAMIC())
    bowl.scale.z = 1.35
    const seat = b.tube(w * 0.5, w * 0.5, 0.035, 0, 0.4, d * 0.1, CERAMIC())
    seat.scale.z = 1.35
    b.tube(0.02, 0.02, 0.012, 0, h * 0.95, -d * 0.36, CHROME())
  },
  basin(b, { w, d, h, main }) {
    b.box(w, h * 0.52, d * 0.94, 0, h * 0.36, 0, WOOD())
    b.soft(w, 0.09, d, 0, h - 0.1, 0, main, 0.02)
    b.tube(w * 0.23, w * 0.2, 0.006, 0, h - 0.012, 0.02, paint('#d6d8d6', { roughness: 0.2 }))
    b.tube(0.012, 0.012, 0.16, 0, h - 0.01, -d * 0.36, CHROME())
    b.box(0.018, 0.018, 0.12, 0, h + 0.13, -d * 0.36 + 0.055, CHROME())
    b.box(w * 0.9, 0.75, 0.012, 0, h + 0.28, -d / 2 + 0.006, paint('#cfdadf', { roughness: 0.05, metalness: 0.9 }))
  },
  bathtub(b, { w, d, h, main }) {
    const t = 0.07
    b.soft(w, 0.12, d, 0, 0, 0, main, 0.03)
    for (const s of [-1, 1]) {
      b.soft(w, h, t, 0, 0, s * (d / 2 - t / 2), main, 0.03)
      b.soft(t, h, d, s * (w / 2 - t / 2), 0, 0, main, 0.03)
    }
    b.box(w - 2 * t, 0.01, d - 2 * t, 0, h * 0.6, 0, paint('#b9d6de', { roughness: 0.05, opacity: 0.7 }))
    b.tube(0.014, 0.014, 0.2, -w / 2 + 0.05, h, 0, CHROME())
  },
  fridge(b, { w, d, h, main }) {
    const steel = main
    b.soft(w, h, d - 0.05, 0, 0, -0.025, steel, 0.015)
    b.soft(w - 0.01, h * 0.62, 0.045, 0, 0.03, d / 2 - 0.024, steel, 0.012)
    b.soft(w - 0.01, h * 0.34, 0.045, 0, h * 0.62 + 0.04, d / 2 - 0.024, steel, 0.012)
    for (const [y, len] of [[h * 0.36, 0.4], [h * 0.68, 0.28]] as const) b.box(0.018, len, 0.03, -w / 2 + 0.07, y, d / 2 + 0.012, CHROME())
  },
  tv(b, { w, d, h, main }) {
    b.soft(w, h, d * 0.5, 0, 0, 0, main, 0.008)
    b.box(w - 0.03, h - 0.03, 0.004, 0, 0.015, d * 0.25 + 0.002, paint('#1d2733', { roughness: 0.08, metalness: 0.3 }))
  },
  plant(b, { w, h, color }) {
    const pot = h * 0.2
    b.tube(w * 0.22, w * 0.16, pot, 0, 0, 0, paint('#d9cfc3', { roughness: 0.9 }))
    b.tube(0.012 * h, 0.018 * h, h * 0.55, 0, pot * 0.9, 0, WOOD())
    const leaf = paint(color, { roughness: 0.75 })
    for (let i = 0; i < 26; i++) {
      const t = i / 26
      const angle = i * 2.399
      const r = w * 0.34 * Math.sin(Math.PI * (0.25 + t * 0.7))
      const mesh = b.ball(w * 0.13, Math.cos(angle) * r, h * (0.42 + t * 0.5), Math.sin(angle) * r, leaf)
      mesh.scale.set(1, 0.22, 0.62)
      mesh.rotation.set(0.3 * Math.sin(i), -angle, 0.5)
    }
  },
  rug(b, { w, d, h, main, color }) {
    b.box(w, h, d, 0, 0, 0, main)
    b.box(w - 0.16, 0.001, d - 0.16, 0, h, 0, paint(`#${new THREE.Color(color).offsetHSL(0, 0, -0.1).getHexString()}`, { roughness: 1 }))
    b.box(w - 0.2, 0.0015, d - 0.2, 0, h, 0, main)
  },
}

/** Procedural catalog furniture in metres: origin on the floor in the middle, front towards +z. */
export function buildAsset(asset: Pick<Asset, 'shape' | 'color' | 'w' | 'd' | 'h'>, finish?: Material): THREE.Group {
  const b = new Builder()
  const kit: Kit = { w: asset.w / 1000, d: asset.d / 1000, h: asset.h / 1000, main: finish ? surface(finish) : paint(asset.color), color: finish?.color ?? asset.color }
  // An uploaded model shows a plain box until its file is loaded.
  if (asset.shape === 'model') b.box(kit.w, kit.h, kit.d, 0, 0, 0, kit.main)
  else BUILD[asset.shape](b, kit)
  return b.finish()
}

export function buildCabinetModel(spec: CabinetSpec, finish: Material | undefined): THREE.Group {
  const b = new Builder()
  const face = finish ? surface(finish) : paint('#e8e4dc')
  const carcass = paint('#d9c4a3', { roughness: 0.8 })
  const material: Record<PartRole, THREE.Material> = { carcass: face, back: carcass, shelf: carcass, front: face, drawer: face, top: paint('#e9e6df', { roughness: 0.25 }), plinth: METAL(), handle: METAL() }
  for (const p of buildCabinet(spec, finish).boxes) {
    b.box(p.w / 1000, p.h / 1000, p.d / 1000, (p.x + p.w / 2 - spec.width / 2) / 1000, p.y / 1000, (p.z + p.d / 2 - spec.depth / 2) / 1000, material[p.role])
  }
  return b.finish()
}

/** Frees geometry only. Materials are shared through the surface cache. */
export function disposeGroup(group: THREE.Object3D) {
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose()
  })
}
