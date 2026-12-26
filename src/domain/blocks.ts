import { parseAmount } from '@/lib/format'
import { newId } from '@/lib/id'
import type { Floor, PlacedItem } from './design'
import { slideWall } from './design'
import { add, boundsOf, contains, distance, dot, insetPolygon, intersect, normalOf, perimeter, project, scale, signedArea, subtract, unit, type Point, type Point3 } from './geometry'

export type BlockUnit = 'unit' | 'm2' | 'm3'
export const BLOCK_UNIT: Record<BlockUnit, string> = { unit: 'unit', m2: 'm²', m3: 'm³' }

/** A modeled shape: an outline on the plan, pulled up to a height. Height 0 is a flat face that waits for its first pull. */
export interface Block {
  id: string
  name: string
  outline: Point[]
  holes: Point[][]
  /** Millimetres above the floor of its level. */
  bottom: number
  height: number
  /** A finish from the catalog. Without one the block shows `color` and has no surface cost. */
  materialId: string | null
  color: string
  /** Blocks with the same group are selected, moved and deleted together. */
  group: string | null
  /** Drawn as a circle, so a pull on its side changes the radius. */
  round: boolean
  /** What building the body costs, on top of the finish. */
  rate: { per: BlockUnit; price: number } | null
}

/** A dimension that stays in the model. */
export interface Measurement {
  id: string
  a: Point3
  b: Point3
}

export const blocksOf = (floor: Floor): Block[] => floor.blocks ?? []
export const measurementsOf = (floor: Floor): Measurement[] => floor.measurements ?? []
const topOf = (block: Block) => block.bottom + block.height
export const ringsOf = (block: Pick<Block, 'outline' | 'holes'>) => [block.outline, ...block.holes]

/** Face of a block. `ring` 0 is the outline, the rest are holes. An edge runs from point `edge` to the next. */
export type Face = { kind: 'top' | 'bottom' } | { kind: 'side'; ring: number; edge: number }

const LEAST = 1
const CIRCLE = 32

export const newBlock = (outline: Point[], bottom: number, round = false): Block =>
  ({ id: newId('block'), name: round ? 'Cylinder' : 'Block', outline: outline.map(({ x, y }) => ({ x, y })), holes: [], bottom, height: 0, materialId: null, color: '#e4ded5', group: null, round, rate: null })

export const rectangle = (a: Point, b: Point): Point[] => [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]
export const circle = (center: Point, radius: number): Point[] =>
  Array.from({ length: CIRCLE }, (_, i) => add(center, { x: Math.cos((i / CIRCLE) * 2 * Math.PI) * radius, y: Math.sin((i / CIRCLE) * 2 * Math.PI) * radius }))

/** An upright panel on a wall face, from `a` to `b` along the wall and `depth` out of it. */
export const panel = (a: Point, b: Point, out: Point, depth: number): Point[] => [a, b, add(b, scale(out, depth)), add(a, scale(out, depth))]

/** True when an outline encloses an area and does not cross itself. */
export function isOutline(ring: readonly Point[]): boolean {
  if (ring.length < 3 || Math.abs(signedArea(ring)) < 100) return false
  return ring.every((p, i) => ring.every((q, j) => {
    const apart = Math.min((j - i + ring.length) % ring.length, (i - j + ring.length) % ring.length)
    return apart < 2 || !intersect(p, ring[(i + 1) % ring.length]!, q, ring[(j + 1) % ring.length]!)
  }))
}

export function blockSize(blocks: readonly Block[]) {
  const { minX, minY, width, height, center } = boundsOf(blocks.flatMap((b) => b.outline))
  const [bottom, top] = [Math.min(...blocks.map((b) => b.bottom)), Math.max(...blocks.map(topOf))]
  return { x: minX, y: minY, w: width, d: height, h: top - bottom, bottom, center }
}

const netArea = (block: Block) => Math.abs(signedArea(block.outline)) - block.holes.reduce((sum, h) => sum + Math.abs(signedArea(h)), 0)

/** Visible surface in m² and volume in m³. The underside and the joint with a part of the same group stacked on top do not count. */
export function blockQuantities(block: Block, all: readonly Block[]): { surfaceM2: number; volumeM3: number } {
  const area = netArea(block)
  const covered = all.filter((b) => b.group && b.group === block.group && b.id !== block.id && b.height > 0 && Math.abs(b.bottom - topOf(block)) < 1).reduce((sum, b) => sum + netArea(b), 0)
  const sides = ringsOf(block).reduce((sum, ring) => sum + perimeter(ring), 0) * block.height
  return { surfaceM2: (Math.max(0, area - covered) + sides) / 1e6, volumeM3: (area * block.height) / 1e9 }
}

/** The selected blocks with everything grouped to them. */
export function withGroups(floor: Floor, ids: readonly string[]): string[] {
  const blocks = blocksOf(floor)
  const groups = new Set(blocks.filter((b) => ids.includes(b.id) && b.group).map((b) => b.group))
  return blocks.filter((b) => ids.includes(b.id) || groups.has(b.group)).map((b) => b.id)
}

export const editBlocks = (floor: Floor, ids: readonly string[], edit: (block: Block) => Block): Floor => ({ ...floor, blocks: blocksOf(floor).map((b) => (ids.includes(b.id) ? edit(b) : b)) })

export function groupBlocks(floor: Floor, ids: readonly string[]): Floor {
  const group = newId('group')
  return editBlocks(floor, ids, (b) => ({ ...b, group }))
}

const outwardOf = (ring: readonly Point[], edge: number): Point => scale(normalOf(unit(ring[edge]!, ring[(edge + 1) % ring.length]!)), signedArea(ring) > 0 ? 1 : -1)

/** Direction a face looks in. A hole looks into its own middle. */
export function faceNormal(block: Block, face: Face): Point3 {
  if (face.kind !== 'side') return { x: 0, y: 0, z: face.kind === 'top' ? 1 : -1 }
  const out = outwardOf(ringsOf(block)[face.ring]!, face.edge)
  return { ...scale(out, face.ring === 0 ? 1 : -1), z: 0 }
}

/** The edge of a block nearest to a point on its side. */
export function sideAt(block: Block, p: Point): Face {
  const edges = ringsOf(block).flatMap((ring, r) => ring.map((a, edge) => ({ ring: r, edge, gap: project(p, a, ring[(edge + 1) % ring.length]!).distance })))
  const { ring, edge } = edges.reduce((best, e) => (e.gap < best.gap ? e : best))
  return { kind: 'side', ring, edge }
}

const insideRing = (ring: readonly Point[], p: Point) => contains(ring, p) || ring.some((a, i) => project(p, a, ring[(i + 1) % ring.length]!).distance < 1)
const crosses = (a: readonly Point[], b: readonly Point[]) => a.some((p, i) => b.some((q, j) => {
  const hit = intersect(p, a[(i + 1) % a.length]!, q, b[(j + 1) % b.length]!)
  return hit && hit.t > 0.001 && hit.t < 0.999 && hit.u > 0.001 && hit.u < 0.999
}))
/** `ring` lies on the solid part of the block, away from its holes. */
function fitsOn(block: Block, ring: readonly Point[]): boolean {
  if (!ring.every((p) => insideRing(block.outline, p)) || crosses(ring, block.outline)) return false
  return block.holes.every((h) => !crosses(ring, h) && !ring.some((p) => contains(h, p)) && !h.some((p) => contains(ring, p)))
}
const touches = (a: readonly Point[], b: readonly Point[]) => a.some((p) => b.some((q, i) => project(p, q, b[(i + 1) % b.length]!).distance < 1))

/** Cuts an outline into the top of a block: a hole when it goes all the way, a recess when it stops halfway. */
function carve(floor: Floor, host: Block, face: Block, depth: number): Floor {
  if (touches(face.outline, host.outline) || host.holes.some((h) => touches(face.outline, h))) throw new Error('Keep the cut away from the edge of the shape.')
  const blocks = blocksOf(floor).filter((b) => b.id !== face.id)
  const open = [...host.holes, face.outline]
  if (depth >= host.height - LEAST) return { ...floor, blocks: blocks.map((b) => (b.id === host.id ? { ...b, holes: open } : b)) }
  const group = host.group ?? newId('group')
  const upper: Block = { ...host, group, bottom: topOf(host) - depth, height: depth, holes: open }
  // A price per unit buys the shape once, so only one half keeps it.
  const lower: Block = { ...host, id: newId('block'), group, height: host.height - depth, rate: host.rate?.per === 'unit' ? null : host.rate }
  return { ...floor, blocks: blocks.flatMap((b) => (b.id === host.id ? [lower, upper] : [b])) }
}

/** Pulls a face out of its block, or pushes it in with a negative distance. */
export function pushFace(floor: Floor, id: string, face: Face, by: number): Floor {
  const block = blocksOf(floor).find((b) => b.id === id)
  if (!block || by === 0) return floor
  const change = (patch: Partial<Block>) => editBlocks(floor, [id], (b) => ({ ...b, ...patch }))
  if (face.kind !== 'side') {
    if (block.height === 0 && by < 0) {
      const host = blocksOf(floor).find((b) => b.id !== id && b.height > 0 && Math.abs(topOf(b) - block.bottom) < 1 && fitsOn(b, block.outline))
      if (!host) throw new Error('There is no shape under this face to cut. Pull it up instead.')
      return carve(floor, host, block, -by)
    }
    const height = block.height + by
    if (height < LEAST) throw new Error('This would flatten the shape. Delete it instead.')
    if (face.kind === 'top') return change({ height })
    if (block.bottom - by < 0) throw new Error('The shape can’t go below the floor.')
    return change({ bottom: block.bottom - by, height })
  }
  const rings = ringsOf(block)
  const ring = rings[face.ring]!
  const inset = face.ring === 0 ? -by : by
  const round = ring.length === CIRCLE && block.round
  const next = insetPolygon(ring, ring.map((_, i) => (round || i === face.edge ? inset : 0)))
  // Pushed past the opposite side, every edge turns around.
  if (next.length !== ring.length || signedArea(next) * signedArea(ring) <= 0 || !isOutline(next) || next.some((p, i) => dot(unit(p, next[(i + 1) % next.length]!), unit(ring[i]!, ring[(i + 1) % ring.length]!)) < 0)) throw new Error('This would fold the shape over itself.')
  const [outline, ...holes] = rings.map((r, i) => (i === face.ring ? next : r)) as [Point[], ...Point[][]]
  if (!holes.every((h) => fitsOn({ ...block, outline, holes: [] }, h)) || holes.some((h, i) => holes.some((k, j) => j > i && (crosses(h, k) || contains(h, k[0]!) || contains(k, h[0]!))))) throw new Error('The face would run into a hole.')
  return change({ outline, holes })
}

/** Slides a wall sideways by `by` in the direction of `normal`. */
export function pushWall(floor: Floor, wallId: string, normal: Point, by: number): Floor {
  const wall = floor.walls.find((w) => w.id === wallId)
  return wall ? slideWall(floor, wall, scale(normal, by)) : floor
}

/** A flat copy of the top outline, `by` millimetres inside the edge. Push it down to hollow the shape. */
export function offsetFace(block: Block, by: number): Block {
  const outline = insetPolygon(block.outline, block.outline.map(() => by))
  const held = outline.length === block.outline.length && outline.every((p, i) => dot(unit(p, outline[(i + 1) % outline.length]!), unit(block.outline[i]!, block.outline[(i + 1) % block.outline.length]!)) > 0)
  if (by <= 0 || !held || !isOutline(outline) || !fitsOn(block, outline)) throw new Error('The offset does not fit inside this face.')
  return { ...newBlock(outline, topOf(block), block.round), name: 'Offset face', materialId: block.materialId, color: block.color }
}

/** Applies one change of place to blocks and furniture. With `copy` the originals stay, and the result names the new parts. */
function relocate(floor: Floor, ids: readonly string[], copy: boolean, block: (b: Block) => Block, item: (i: PlacedItem) => PlacedItem): { floor: Floor; ids: string[] } {
  if (!copy) return { ids: [...ids], floor: { ...editBlocks(floor, ids, block), items: floor.items.map((i) => (ids.includes(i.id) ? item(i) : i)) } }
  const groups = new Map<string, string>()
  const groupOf = (old: string | null) => {
    if (!old) return null
    if (!groups.has(old)) groups.set(old, newId('group'))
    return groups.get(old)!
  }
  const blocks = blocksOf(floor).filter((b) => ids.includes(b.id)).map((b) => ({ ...block(b), id: newId('block'), group: groupOf(b.group) }))
  const items = floor.items.filter((i) => ids.includes(i.id)).map((i) => ({ ...item(i), id: newId('item') }))
  return { ids: [...blocks, ...items].map((p) => p.id), floor: { ...floor, blocks: [...blocksOf(floor), ...blocks], items: [...floor.items, ...items] } }
}

const mapRings = (b: Block, move: (p: Point) => Point): Block => ({ ...b, outline: b.outline.map(move), holes: b.holes.map((h) => h.map(move)) })

export function moveParts(floor: Floor, ids: readonly string[], by: Point3, copy = false) {
  // Nothing sinks below the floor it stands on.
  const lift = (from: number) => Math.max(0, from + by.z)
  return relocate(floor, ids, copy, (b) => ({ ...mapRings(b, (p) => add(p, by)), bottom: lift(b.bottom) }), (i) => ({ ...i, x: i.x + by.x, y: i.y + by.y, elevation: lift(i.elevation) }))
}

/** Turns parts around a point, clockwise on the plan. */
export function turnParts(floor: Floor, ids: readonly string[], about: Point, degrees: number, copy = false) {
  const angle = (degrees * Math.PI) / 180
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const turn = (p: Point): Point => {
    const d = subtract(p, about)
    return { x: about.x + d.x * c - d.y * s, y: about.y + d.x * s + d.y * c }
  }
  return relocate(floor, ids, copy, (b) => mapRings(b, turn), (i) => ({ ...i, ...turn(i), rotation: (((i.rotation + degrees) % 360) + 360) % 360 }))
}

/** Copies in a row. `divide` spreads them over the distance `by`, otherwise each one is `by` further. The first copy exists already. */
export function arrayParts(floor: Floor, ids: readonly string[], by: Point3, count: number, divide: boolean): Floor {
  const steps = Array.from({ length: count - 1 }, (_, i) => (divide ? (i + 1) / count : i + 2))
  return steps.reduce((next, k) => moveParts(next, ids, { x: by.x * k, y: by.y * k, z: by.z * k }, true).floor, floor)
}

/** Stretches blocks from their corner nearest the plan origin. */
export function resizeBlocks(floor: Floor, ids: readonly string[], size: Partial<Record<'w' | 'd' | 'h', number>>): Floor {
  const now = blockSize(blocksOf(floor).filter((b) => ids.includes(b.id)))
  const [kx, ky, kz] = (['w', 'd', 'h'] as const).map((side) => (now[side] > 0 ? (size[side] ?? now[side]) / now[side] : 1)) as [number, number, number]
  return editBlocks(floor, ids, (b) => ({
    ...mapRings(b, (p) => ({ x: now.x + (p.x - now.x) * kx, y: now.y + (p.y - now.y) * ky })),
    // A flat face has no height to stretch, so it takes the height as given.
    ...(now.h > 0 ? { bottom: now.bottom + (b.bottom - now.bottom) * kz, height: b.height * kz } : { height: size.h ?? 0 }),
    round: b.round && Math.abs(kx - ky) < 0.001,
  }))
}

/** Flips blocks left to right around their middle. */
export function mirrorBlocks(floor: Floor, ids: readonly string[]): Floor {
  const { center } = blockSize(blocksOf(floor).filter((b) => ids.includes(b.id)))
  return editBlocks(floor, ids, (b) => mapRings(b, (p) => ({ x: 2 * center.x - p.x, y: p.y })))
}

export type SnapKind = 'Endpoint' | 'Midpoint' | 'Center'
interface SnapPoint {
  kind: SnapKind
  at: Point3
  /** The block or wall it belongs to. */
  part: string
}

/** Points a tool jumps to: corners, middles of edges and centers of circles, on blocks and walls. */
export function snapPoints(floor: Floor, shows: { blocks: boolean; walls: boolean }): SnapPoint[] {
  const ring = (part: string, points: readonly Point[], heights: readonly number[]) => heights.flatMap((z) => points.flatMap((p, i): SnapPoint[] => {
    const q = points[(i + 1) % points.length]!
    return [{ kind: 'Endpoint', at: { ...p, z }, part }, { kind: 'Midpoint', at: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z }, part }]
  }))
  const blocks = shows.blocks ? blocksOf(floor) : []
  const walls = shows.walls ? floor.walls : []
  return [
    ...blocks.flatMap((b) => {
      const heights = b.height > 0 ? [b.bottom, topOf(b)] : [b.bottom]
      if (!b.round) return ringsOf(b).flatMap((r) => ring(b.id, r, heights))
      const { center } = boundsOf(b.outline)
      const quarters = b.outline.filter((_, i) => i % (CIRCLE / 4) === 0)
      return [...heights.flatMap((z): SnapPoint[] => [{ kind: 'Center', at: { ...center, z }, part: b.id }, ...quarters.map((p) => ({ kind: 'Endpoint' as const, at: { ...p, z }, part: b.id }))]), ...b.holes.flatMap((r) => ring(b.id, r, heights))]
    }),
    ...walls.flatMap((w) => {
      const out = scale(normalOf(unit(w.a, w.b)), w.thickness / 2)
      return ring(w.id, [add(w.a, out), add(w.b, out), subtract(w.b, out), subtract(w.a, out)], [0, floor.height])
    }),
  ]
}

const LENGTH = /^(-?[\d.,]+)\s*(mm|cm|m)?$/
const IN_MM = { mm: 1, cm: 10, m: 1000 }
function lengthOf(text: string): number | null {
  const [, digits, name] = LENGTH.exec(text.trim()) ?? []
  const value = parseAmount(digits ?? '-') * IN_MM[(name ?? 'mm') as keyof typeof IN_MM]
  return Number.isFinite(value) ? value : null
}

/** What someone types while a tool is busy: "3000", "2.5 m", "3000 x 2000", "x4" for more copies, "/4" to divide. */
type Entry = { kind: 'length'; value: number } | { kind: 'size'; a: number; b: number } | { kind: 'array'; count: number; divide: boolean }
export function parseEntry(text: string, pair: boolean): Entry | null {
  const typed = text.trim().toLowerCase()
  const [, mark, count] = /^([x*/])\s*(\d+)$/.exec(typed) ?? []
  if (mark) return Number(count) >= 2 && Number(count) <= 100 ? { kind: 'array', count: Number(count), divide: mark === '/' } : null
  if (pair) {
    const parts = typed.split(/[x×;*]/.test(typed) ? /[x×;*]/ : ',').map(lengthOf)
    return parts.length === 2 && parts[0] !== null && parts[1] !== null ? { kind: 'size', a: parts[0]!, b: parts[1]! } : null
  }
  const value = lengthOf(typed)
  return value === null ? null : { kind: 'length', value }
}

export const gap3 = (a: Point3, b: Point3) => Math.hypot(distance(a, b), a.z - b.z)
