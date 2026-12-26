import { CATEGORY, type BimElement, type BimModel, type Prism, type Tube } from './bim'
import { boundsOf, dot, normalOf, scale, add, signedArea, subtract, unit, type Point, type Point3 } from './geometry'

export type ClashKind = 'clash' | 'clearance' | 'sleeve'
export const CLASH_LABEL: Record<ClashKind, string> = { clash: 'Clash', clearance: 'Blocked door', sleeve: 'Wall penetration' }

export interface Clash {
  id: string
  kind: ClashKind
  a: BimElement
  b: BimElement
  at: Point3
  detail: string
}

/** Overlaps smaller than this come from rounding, not from the design. */
const TOLERANCE = 20

const middle = (a: Point3, b: Point3, t: number): Point3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t })
const length = (t: Tube) => Math.hypot(t.b.x - t.a.x, t.b.y - t.a.y, t.b.z - t.a.z)

/** How deep two convex outlines overlap, along the direction where they overlap least. */
function overlap(a: readonly Point[], b: readonly Point[]): number {
  let least = Infinity
  for (const ring of [a, b]) {
    ring.forEach((p, i) => {
      const n = normalOf(unit(p, ring[(i + 1) % ring.length]!))
      const [da, db] = [a.map((q) => dot(q, n)), b.map((q) => dot(q, n))]
      least = Math.min(least, Math.min(Math.max(...da), Math.max(...db)) - Math.max(Math.min(...da), Math.min(...db)))
    })
  }
  return least
}

function blocksMeet(a: Prism, b: Prism): Point3 | null {
  const height = Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom)
  if (height <= TOLERANCE || overlap(a.outline, b.outline) <= TOLERANCE) return null
  const [p, q] = [boundsOf(a.outline), boundsOf(b.outline)]
  const centre = (low: 'minX' | 'minY', high: 'maxX' | 'maxY') => (Math.max(p[low], q[low]) + Math.min(p[high], q[high])) / 2
  return { x: centre('minX', 'maxX'), y: centre('minY', 'maxY'), z: Math.max(a.bottom, b.bottom) + height / 2 }
}

/** The stretch of a tube inside a convex block, as positions along it. */
function inside(tube: Tube, block: Prism): [number, number] | null {
  let [from, to] = [0, 1]
  const clip = (start: number, end: number) => {
    // Keeps the side where the value stays below zero.
    if (start > 0 && end > 0) from = 2
    else if (start > 0) from = Math.max(from, start / (start - end))
    else if (end > 0) to = Math.min(to, start / (start - end))
  }
  const r = tube.radius
  clip(tube.a.z - block.top - r, tube.b.z - block.top - r)
  clip(block.bottom - r - tube.a.z, block.bottom - r - tube.b.z)
  const outward = signedArea(block.outline) > 0 ? 1 : -1
  block.outline.forEach((p, i) => {
    const n = scale(normalOf(unit(p, block.outline[(i + 1) % block.outline.length]!)), outward)
    clip(dot(subtract(tube.a, p), n) - r, dot(subtract(tube.b, p), n) - r)
  })
  return to - from > 1e-6 ? [from, to] : null
}

/** Closest points of two segments, after Ericson, Real-Time Collision Detection, 5.1.9. */
function closest(p: Tube, q: Tube): { gap: number; at: Point3 } {
  const sub = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
  const dot3 = (a: Point3, b: Point3) => a.x * b.x + a.y * b.y + a.z * b.z
  const clamp = (n: number) => Math.min(1, Math.max(0, n))
  const [d1, d2, r] = [sub(p.b, p.a), sub(q.b, q.a), sub(p.a, q.a)]
  const [a, e, f, c, b] = [dot3(d1, d1), dot3(d2, d2), dot3(d2, r), dot3(d1, r), dot3(d1, d2)]
  if (a < 1 || e < 1) return { gap: Infinity, at: p.a }
  const parallel = a * e - b * b
  let s = parallel > 1e-6 ? clamp((b * f - c * e) / parallel) : 0
  let t = (b * s + f) / e
  if (t < 0 || t > 1) {
    t = clamp(t)
    s = clamp((b * t - c) / a)
  }
  const [m, n] = [middle(p.a, p.b, s), middle(q.a, q.b, t)]
  return { gap: Math.hypot(m.x - n.x, m.y - n.y, m.z - n.z), at: middle(m, n, 0.5) }
}

const prisms = (e: BimElement) => e.solids.filter((s) => s.kind === 'prism')
const isSeat = (e: BimElement) => e.asset === 'chair'
const isTable = (e: BimElement) => e.asset === 'table'
const isBuiltIn = (e: BimElement) => e.asset === 'sanitary' || e.asset === 'appliance'
const holds = (e: BimElement) => e.asset === 'cabinet' || e.asset === 'storage'
/** Chairs slide under tables, and basins and ovens sit in cabinets. */
const belongs = (a: BimElement, b: BimElement) => (isSeat(a) && isTable(b)) || (isBuiltIn(a) && holds(b))

const short = (n: number) => `${Math.round(n).toLocaleString('en-GB')} mm`

/** The floor a door leaf sweeps, on the side the plan draws it. */
function swing(door: BimElement): Prism | null {
  const leaf = prisms(door)[0]
  if (!leaf) return null
  const [p, q] = [leaf.outline[0]!, leaf.outline[1]!]
  const out = scale(normalOf(unit(p, q)), door.length!)
  return { ...leaf, outline: [add(p, out), add(q, out), q, p], bottom: leaf.bottom + TOLERANCE }
}

/** Finds parts that occupy the same space, furniture in the way of doors, and pipes that need a hole in a wall. Worst first. */
export function findClashes({ elements, levels }: BimModel): Clash[] {
  const found: Clash[] = []
  const report = (kind: ClashKind, a: BimElement, b: BimElement, at: Point3, detail: string) => {
    found.push({ id: `${kind}:${a.id}:${b.id}`, kind, a, b, at, detail })
  }
  for (const level of levels) {
    const here = (category: BimElement['category']) => elements.filter((e) => e.levelId === level.id && e.category === category)
    const [furniture, walls, doors, windows, pipes] = [here('furniture'), here('wall'), here('door'), here('window'), here('pipe')]

    furniture.forEach((a, i) => {
      for (const b of furniture.slice(i + 1)) {
        if (belongs(a, b) || belongs(b, a)) continue
        const at = blocksMeet(prisms(a)[0]!, prisms(b)[0]!)
        if (at) report('clash', a, b, at, 'Two pieces of furniture share the same space')
      }
      for (const wall of walls) {
        const at = prisms(wall).map((w) => blocksMeet(prisms(a)[0]!, w)).find(Boolean)
        if (at) report('clash', a, wall, at, 'Furniture runs into a wall')
      }
      for (const door of doors) {
        const zone = swing(door)
        const at = zone && blocksMeet(prisms(a)[0]!, zone)
        if (at) report('clearance', a, door, at, `Door ${door.mark} needs ${short(door.length!)} of swing space`)
      }
    })

    pipes.forEach((a, i) => {
      const tube = a.solids[0] as Tube
      for (const b of pipes.slice(i + 1)) {
        if (a.system === b.system) continue
        const other = b.solids[0] as Tube
        const { gap, at } = closest(tube, other)
        const need = tube.radius + other.radius
        if (gap < need - 1) report('clash', a, b, at, `Centerlines are ${short(gap)} apart, minimum ${short(need)}`)
      }
      for (const wall of walls) {
        const hits = prisms(wall).flatMap((block) => {
          const hit = inside(tube, block)
          return hit ? [hit] : []
        })
        if (hits.length === 0) continue
        const [from, to] = [Math.min(...hits.map((h) => h[0])), Math.max(...hits.map((h) => h[1]))]
        const buried = (to - from) * length(tube)
        report('sleeve', a, wall, middle(tube.a, tube.b, (from + to) / 2), buried > wall.thickness! * 2 ? `Buried in the wall for ${short(buried)}` : `Needs a sleeve for ${a.size}`)
      }
      for (const b of [...doors, ...windows, ...furniture]) {
        const block = prisms(b)[0]
        // A pipe that ends inside a cabinet serves the fixture in it.
        if (!block || [tube.a, tube.b].some((end) => inside({ kind: 'tube', a: end, b: { ...end, z: end.z + 1 }, radius: 0 }, block))) continue
        const hit = inside(tube, block)
        if (hit) report('clash', a, b, middle(tube.a, tube.b, (hit[0] + hit[1]) / 2), `Line runs through ${b.category === 'furniture' ? '' : 'a '}${CATEGORY[b.category].toLowerCase()}`)
      }
    })
  }
  const order = Object.keys(CLASH_LABEL)
  return found.toSorted((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
}
