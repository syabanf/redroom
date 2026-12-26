import { newId } from '@/lib/id'
import type { Block, Measurement } from './blocks'
import type { CabinetSpec } from './cabinet'
import { scaleMep, type Mep } from './mep'
import { add, boundsOf, distance, lerp, project, type Point } from './geometry'

/** `existing` walls stand on site already; only `new` walls enter the budget. */
export type WallKind = 'existing' | 'new'
export type OpeningType = 'door' | 'window'

export interface Wall {
  id: string
  a: Point
  b: Point
  thickness: number
  kind: WallKind
}

export interface Opening {
  id: string
  wallId: string
  type: OpeningType
  /** Distance in mm from wall end `a` to the middle of the opening. */
  at: number
  width: number
  height: number
  sill: number
  /** An existing opening is drawn but costs nothing. */
  kind: WallKind
}

/** Finishes and the name of a room. The room itself is derived from the walls around `anchor`. */
export interface RoomSettings {
  id: string
  name: string
  anchor: Point
  floorId: string | null
  wallId: string | null
  ceilingId: string | null
}

export interface PlacedItem {
  id: string
  /** A catalog asset, or null for a parametric cabinet. */
  assetId: string | null
  cabinet: CabinetSpec | null
  name: string
  x: number
  y: number
  elevation: number
  /** Degrees, clockwise on the plan. */
  rotation: number
  w: number
  d: number
  h: number
  finishId: string | null
}

export interface PlanImage {
  imageId: string
  /** Where the image's top left corner sits on the floor, in mm. */
  x: number
  y: number
  width: number
  height: number
  mmPerPx: number
  calibrated: boolean
  opacity: number
  visible: boolean
}

export interface Floor {
  id: string
  name: string
  height: number
  plan: PlanImage | null
  walls: Wall[]
  openings: Opening[]
  rooms: RoomSettings[]
  items: PlacedItem[]
  /** Pipes, cables and their connection points. Absent until someone opens the MEP panel. */
  mep?: Mep
  /** Shapes drawn in the 3D view, and the dimensions between them. Absent until someone draws one. */
  blocks?: Block[]
  measurements?: Measurement[]
}

export interface Design {
  floors: Floor[]
}

export const OPENING_LABEL: Record<OpeningType, string> = { door: 'Door', window: 'Window' }
export const OPENING_DEFAULT: Record<OpeningType, Pick<Opening, 'width' | 'height' | 'sill'>> = {
  door: { width: 900, height: 2100, sill: 0 },
  window: { width: 1200, height: 1200, sill: 900 },
}

/** How much of an opening shows below the ceiling. */
export const openHeight = (o: Opening, ceiling: number) => Math.max(0, Math.min(o.height, ceiling - o.sill))

/** Cuts a stretch of wall at every opening edge and lists the open heights in each part, so overlapping openings count once. */
export function openingStrips(openings: readonly Opening[], from: number, to: number, ceiling: number): { from: number; to: number; gaps: [bottom: number, top: number][] }[] {
  const shown = openings.filter((o) => openHeight(o, ceiling) > 0)
  const cuts = [...new Set([from, to, ...shown.flatMap((o) => [o.at - o.width / 2, o.at + o.width / 2])])].filter((x) => x >= from && x <= to).sort((a, b) => a - b)
  return cuts.slice(1).map((end, i) => {
    const start = cuts[i]!
    const middle = (start + end) / 2
    const gaps = shown
      .filter((o) => Math.abs(middle - o.at) < o.width / 2)
      .map((o): [number, number] => [o.sill, o.sill + openHeight(o, ceiling)])
      .sort((a, b) => a[0] - b[0])
      .reduce<[number, number][]>((merged, [bottom, top]) => {
        const last = merged.at(-1)
        if (!last || bottom > last[1]) return [...merged, [bottom, top]]
        return [...merged.slice(0, -1), [last[0], Math.max(last[1], top)]]
      }, [])
    return { from: start, to: end, gaps }
  })
}

/** Area in mm² that openings take out of one wall. */
export const openArea = (openings: readonly Opening[], ceiling: number) =>
  openingStrips(openings, -Infinity, Infinity, ceiling).reduce((sum, s) => sum + s.gaps.reduce((open, [bottom, top]) => open + (s.to - s.from) * (top - bottom), 0), 0)

export const wallLength = (wall: Wall) => distance(wall.a, wall.b)

export const emptyFloor = (name: string): Floor => ({
  id: newId('floor'),
  name,
  height: 2800,
  plan: null,
  walls: [],
  openings: [],
  rooms: [],
  items: [],
})

export const emptyDesign = (): Design => ({ floors: [emptyFloor('Floor 1')] })

/** Keeps an opening inside its wall. */
export function clampOpening(opening: Opening, wall: Wall): Opening {
  const length = wallLength(wall)
  const width = Math.min(opening.width, length)
  return { ...opening, width, at: Math.min(length - width / 2, Math.max(width / 2, opening.at)) }
}

/**
 * Changes the real size of the drawing. Everything traced over it scales along,
 * so walls stay on their lines when the scale is corrected late.
 */
export function calibrate(floor: Floor, mmPerPx: number): Floor {
  if (!floor.plan) throw new Error('This floor has no plan to calibrate yet.')
  const { plan } = floor
  const k = mmPerPx / plan.mmPerPx
  // The middle of the drawing stays put, so a level lined up with the one below stays lined up.
  const about = { x: plan.x + (plan.width * plan.mmPerPx) / 2, y: plan.y + (plan.height * plan.mmPerPx) / 2 }
  const move = (p: Point) => ({ x: about.x + (p.x - about.x) * k, y: about.y + (p.y - about.y) * k })
  const scaled: Floor = {
    ...floor,
    plan: { ...plan, ...move(plan), mmPerPx, calibrated: true },
    walls: floor.walls.map((w) => ({ ...w, a: move(w.a), b: move(w.b) })),
    openings: floor.openings.map((o) => ({ ...o, at: o.at * k })),
    rooms: floor.rooms.map((r) => ({ ...r, anchor: move(r.anchor) })),
    items: floor.items.map((i) => ({ ...i, ...move(i) })),
    mep: floor.mep && scaleMep(floor.mep, k, about),
    blocks: floor.blocks?.map((b) => ({ ...b, outline: b.outline.map(move), holes: b.holes.map((h) => h.map(move)) })),
    measurements: floor.measurements?.map((m) => ({ ...m, a: { ...m.a, ...move(m.a) }, b: { ...m.b, ...move(m.b) } })),
  }
  return withWalls(scaled, scaled.walls)
}

/** Drags one wall end, with every wall that shares the corner. */
export function moveCorner(floor: Floor, from: Point, to: Point): Floor {
  const move = (p: Point) => (distance(p, from) < 1 ? to : p)
  const walls = floor.walls.map((w) => ({ ...w, a: move(w.a), b: move(w.b) })).filter((w) => wallLength(w) > 50)
  return withWalls(floor, walls)
}

/** Slides a wall sideways. Every wall end touching it follows, corners and T junctions alike. */
export function slideWall(floor: Floor, wall: Wall, shift: Point): Floor {
  const move = (p: Point) => (project(p, wall.a, wall.b).distance < 1 ? add(p, shift) : p)
  const walls = floor.walls.map((w) => ({ ...w, a: move(w.a), b: move(w.b) })).filter((w) => wallLength(w) > 50)
  return withWalls(floor, walls)
}

/** Replaces the walls and drops openings that lost theirs. An opening stays where it was in the plan when its wall gets longer or shorter. */
export function withWalls(floor: Floor, walls: Wall[]): Floor {
  const byId = new Map(walls.map((w) => [w.id, w]))
  const openings = floor.openings.flatMap((o) => {
    const wall = byId.get(o.wallId)
    if (!wall) return []
    const old = floor.walls.find((w) => w.id === wall.id)
    if (!old || (distance(old.a, wall.a) === 0 && distance(old.b, wall.b) === 0)) return [clampOpening(o, wall)]
    const centre = lerp(old.a, old.b, o.at / wallLength(old))
    return [clampOpening({ ...o, at: project(centre, wall.a, wall.b).t * wallLength(wall) }, wall)]
  })
  return { ...floor, walls, openings }
}

/** Copies a floor for the next level up, with fresh ids and no plan image. */
export function duplicateFloor(floor: Floor, name: string): Floor {
  const wallIds = new Map(floor.walls.map((w) => [w.id, newId('wall')]))
  return {
    ...floor,
    id: newId('floor'),
    name,
    plan: null,
    walls: floor.walls.map((w) => ({ ...w, id: wallIds.get(w.id)! })),
    openings: floor.openings.map((o) => ({ ...o, id: newId('opening'), wallId: wallIds.get(o.wallId)! })),
    rooms: floor.rooms.map((r) => ({ ...r, id: newId('room') })),
    items: [],
    mep: undefined,
    blocks: undefined,
    measurements: undefined,
  }
}

export function floorBounds(floor: Floor) {
  const points = floor.walls.flatMap((w) => [w.a, w.b])
  if (points.length) return boundsOf(points)
  if (floor.plan) {
    const { x, y, width, height, mmPerPx } = floor.plan
    return boundsOf([{ x, y }, { x: x + width * mmPerPx, y: y + height * mmPerPx }])
  }
  return boundsOf([{ x: 0, y: 0 }, { x: 10_000, y: 8_000 }])
}

/** Centres a new drawing on the walls of its floor, or on another floor's walls so the storeys line up. */
export function centrePlan(plan: PlanImage, floor: Floor, floors: readonly Floor[]): PlanImage {
  const guide = [floor, ...floors].find((f) => f.walls.length > 0)
  if (!guide) return plan
  const { center } = floorBounds(guide)
  return { ...plan, x: center.x - (plan.width * plan.mmPerPx) / 2, y: center.y - (plan.height * plan.mmPerPx) / 2 }
}

/** The four floor corners of an item, for collision and drawing. */
export function footprint(item: Pick<PlacedItem, 'x' | 'y' | 'w' | 'd' | 'rotation'>): Point[] {
  const angle = (item.rotation * Math.PI) / 180
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const [px, py] = [(sx! * item.w) / 2, (sy! * item.d) / 2]
    return { x: item.x + px * c - py * s, y: item.y + px * s + py * c }
  })
}
