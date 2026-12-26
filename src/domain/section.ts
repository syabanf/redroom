import type { BimElement, BimModel } from './bim'
import { boundsOf, dot, type Point } from './geometry'

/** A vertical cut through the building. `at` is a plan coordinate on the axis the viewer looks along. */
export interface CutPlane {
  look: Point
  right: Point
  at: number
}

export type SectionId = 'a' | 'b' | 'front' | 'back' | 'left' | 'right'
export const SECTION_LABEL: Record<SectionId, string> = { a: 'Section A-A', b: 'Section B-B', front: 'Front elevation', back: 'Rear elevation', left: 'Left elevation', right: 'Right elevation' }

const NORTH = { look: { x: 0, y: -1 }, right: { x: 1, y: 0 } }
const WEST = { look: { x: -1, y: 0 }, right: { x: 0, y: -1 } }
/** Elevations stand this far outside the walls. */
const OUTSIDE = 2000

/** `cut.a` is the y of section A-A and `cut.b` the x of B-B. The front of the building is the bottom of the plan. */
export function planeOf(id: SectionId, { bounds }: BimModel, cut: { a: number; b: number }): CutPlane {
  if (id === 'a') return { ...NORTH, at: cut.a }
  if (id === 'b') return { ...WEST, at: cut.b }
  if (id === 'front') return { ...NORTH, at: bounds.maxY + OUTSIDE }
  if (id === 'right') return { ...WEST, at: bounds.maxX + OUTSIDE }
  if (id === 'back') return { look: { x: 0, y: 1 }, right: { x: -1, y: 0 }, at: bounds.minY - OUTSIDE }
  return { look: { x: 1, y: 0 }, right: { x: 0, y: 1 }, at: bounds.minX - OUTSIDE }
}

export interface Rect {
  from: number
  to: number
  bottom: number
  top: number
}
interface SectionPart {
  element: BimElement
  /** Distance behind the cut. Parts come far to near. */
  depth: number
  /** Where the part ends behind the plane. */
  far: number
  /** Seen behind the plane. */
  beyond: Rect[]
  /** Sliced by the plane. */
  cut: Rect[]
  /** Pipes behind the plane, and the round ends of those it slices. */
  lines: { from: Point; to: Point; radius: number }[]
  ends: { at: Point; radius: number }[]
}

/** x along the drawing, y as the distance behind the plane. */
const turn = (p: Point, { look, right, at }: CutPlane): Point => ({ x: dot(p, right), y: dot(p, look) - at * (look.x + look.y) })

/** Keeps the part of a polygon behind the plane. */
function behind(polygon: readonly Point[]): Point[] {
  return polygon.flatMap((p, i) => {
    const q = polygon[(i + 1) % polygon.length]!
    const crossing = p.y >= 0 !== q.y >= 0 ? [{ x: p.x + ((0 - p.y) / (q.y - p.y)) * (q.x - p.x), y: 0 }] : []
    return p.y >= 0 ? [p, ...crossing] : crossing
  })
}

/** Stretches of the plane that lie inside a polygon and outside its holes. */
function slices(rings: readonly (readonly Point[])[]): [number, number][] {
  const crossings = rings.flatMap((ring) => ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length]!
    return p.y >= 0 !== q.y >= 0 ? [p.x + ((0 - p.y) / (q.y - p.y)) * (q.x - p.x)] : []
  })).toSorted((a, b) => a - b)
  return crossings.flatMap((x, i): [number, number][] => (i % 2 === 0 && crossings[i + 1] !== undefined && crossings[i + 1]! - x > 1 ? [[x, crossings[i + 1]!]] : []))
}

/** What a viewer at the plane sees: cut faces, and everything behind them from far to near. */
export function sectionOf(elements: readonly BimElement[], plane: CutPlane): SectionPart[] {
  return elements.flatMap((element): SectionPart[] => {
    const part: SectionPart = { element, depth: Infinity, far: 0, beyond: [], cut: [], lines: [], ends: [] }
    for (const solid of element.solids) {
      if (solid.kind === 'tube') {
        const [a, b] = [turn(solid.a, plane), turn(solid.b, plane)]
        if (a.y < 0 && b.y < 0) continue
        const t = a.y < 0 !== b.y < 0 ? -a.y / (b.y - a.y) : null
        const at = (p: Point, z: number) => ({ x: p.x, y: z })
        const hit = t === null ? null : { x: a.x + (b.x - a.x) * t, y: solid.a.z + (solid.b.z - solid.a.z) * t }
        if (hit) part.ends.push({ at: hit, radius: solid.radius })
        part.lines.push({ from: a.y < 0 ? hit! : at(a, solid.a.z), to: b.y < 0 ? hit! : at(b, solid.b.z), radius: solid.radius })
        part.depth = Math.min(part.depth, Math.max(0, Math.min(a.y, b.y)))
        part.far = Math.max(part.far, a.y, b.y)
        continue
      }
      const rings = [solid.outline, ...solid.holes].map((ring) => ring.map((p) => turn(p, plane)))
      const { bottom, top } = solid
      const seen = behind(rings[0]!)
      if (seen.length < 3) continue
      const { minX, maxX, minY, maxY } = boundsOf(seen)
      part.beyond.push({ from: minX, to: maxX, bottom, top })
      part.depth = Math.min(part.depth, minY)
      part.far = Math.max(part.far, maxY)
      part.cut.push(...slices(rings).map(([from, to]) => ({ from, to, bottom, top })))
    }
    return part.depth === Infinity ? [] : [part]
  }).toSorted((a, b) => (Math.abs(b.depth - a.depth) > 1 ? b.depth - a.depth : b.far - a.far))
}
