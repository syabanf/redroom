import { newId } from '@/lib/id'
import { openArea, openingStrips, wallLength, type Floor, type Opening, type RoomSettings, type Wall } from './design'
import { add, contains, cross, distance, insetPolygon, interiorPoint, intersect, lerp, normalOf, perimeter, project, scale, signedArea, unit, type Point } from './geometry'

/** Wall ends closer than this count as one corner. */
const JOIN = 20

/** A stretch of wall between two junctions, with the room on each side. */
export interface WallSpan {
  wall: Wall
  /** Distances in mm from wall end `a`. */
  from: number
  to: number
  /** The room on the normal side of a to b, and on the other side. */
  front: string | null
  back: string | null
  /** Ends inside a room, so no room outline follows it. */
  loose: boolean
}

export interface Room {
  settings: RoomSettings
  /** Wall centre lines. */
  outline: Point[]
  /** Finished wall faces. Areas come from this line. */
  inner: Point[]
  /** Outlines of structures standing free inside the room. */
  holes: Point[][]
  areaM2: number
  perimeterMm: number
}

export interface FloorAnalysis {
  rooms: Room[]
  spans: WallSpan[]
}

interface Edge {
  wall: Wall
  from: number
  to: number
  u: number
  v: number
}

function splitWalls(walls: readonly Wall[]): { nodes: Point[]; edges: Edge[] } {
  const nodes: Point[] = []
  const nodeAt = (p: Point) => {
    const found = nodes.findIndex((n) => distance(n, p) < JOIN)
    return found >= 0 ? found : nodes.push(p) - 1
  }
  const edges: Edge[] = []
  for (const wall of walls) {
    const length = wallLength(wall)
    if (length < JOIN) continue
    const cuts = [0, length]
    for (const other of walls) {
      if (other === wall) continue
      for (const end of [other.a, other.b]) {
        const hit = project(end, wall.a, wall.b)
        if (hit.distance < JOIN) cuts.push(hit.t * length)
      }
      const crossing = intersect(wall.a, wall.b, other.a, other.b)
      if (crossing) cuts.push(crossing.t * length)
    }
    cuts.sort((a, b) => a - b)
    let start = 0
    for (const cut of cuts) {
      if (cut - start < JOIN) continue
      const end = length - cut < JOIN ? length : cut
      const u = nodeAt(lerp(wall.a, wall.b, start / length))
      const v = nodeAt(lerp(wall.a, wall.b, end / length))
      // Two walls traced on top of each other make one edge.
      if (u !== v && !edges.some((e) => (e.u === u && e.v === v) || (e.u === v && e.v === u))) edges.push({ wall, from: start, to: end, u, v })
      start = end
    }
  }
  return { nodes, edges }
}

/** Drops dead ends until only closed loops remain. */
function loopEdges(edges: readonly Edge[]): Edge[] {
  let kept = [...edges]
  for (;;) {
    const degree = new Map<number, number>()
    for (const e of kept) for (const n of [e.u, e.v]) degree.set(n, (degree.get(n) ?? 0) + 1)
    const next = kept.filter((e) => degree.get(e.u)! > 1 && degree.get(e.v)! > 1)
    if (next.length === kept.length) return kept
    kept = next
  }
}

/** Walks every loop of the wall graph once. Inner faces come out clockwise, outer contours anticlockwise. */
function faces(nodes: readonly Point[], edges: readonly Edge[]): { outline: Point[]; thickness: number[] }[] {
  const out = new Map<number, { edge: Edge; to: number; angle: number }[]>()
  for (const edge of edges) {
    for (const [from, to] of [[edge.u, edge.v], [edge.v, edge.u]] as const) {
      const angle = Math.atan2(nodes[to]!.y - nodes[from]!.y, nodes[to]!.x - nodes[from]!.x)
      out.set(from, [...(out.get(from) ?? []), { edge, to, angle }])
    }
  }
  for (const list of out.values()) list.sort((a, b) => a.angle - b.angle)
  const seen = new Set<string>()
  const result: { outline: Point[]; thickness: number[] }[] = []
  for (const [start, list] of out) {
    for (const first of list) {
      if (seen.has(`${start}>${first.to}`)) continue
      const outline: Point[] = []
      const thickness: number[] = []
      let from = start
      let step = first
      while (!seen.has(`${from}>${step.to}`)) {
        seen.add(`${from}>${step.to}`)
        outline.push(nodes[from]!)
        thickness.push(step.edge.wall.thickness)
        const options = out.get(step.to)!
        const back = options.findIndex((o) => o.to === from)
        from = step.to
        step = options[(back - 1 + options.length) % options.length]!
      }
      result.push({ outline, thickness })
    }
  }
  return result
}

const smallestAround = (rooms: readonly { settings: RoomSettings; outline: Point[] }[], p: Point) =>
  rooms
    .filter((r) => contains(r.outline, p))
    .sort((a, b) => Math.abs(signedArea(a.outline)) - Math.abs(signedArea(b.outline)))[0]

/**
 * Finds the rooms a set of walls encloses. A room picks up the settings whose anchor lies inside it;
 * a room without any gets a temporary entry that `syncRooms` makes permanent.
 */
export function analyzeFloor(floor: Floor): FloorAnalysis {
  const { nodes, edges } = splitWalls(floor.walls)
  const closed = loopEdges(edges)
  const loops = faces(nodes, closed)
  const inside = loops
    .filter((f) => signedArea(f.outline) > 100_000)
    .sort((a, b) => signedArea(a.outline) - signedArea(b.outline))
  const contours = loops.filter((f) => signedArea(f.outline) < 0)

  const taken = new Set<string>()
  const usedNames = new Set(floor.rooms.map((r) => r.name))
  const named = inside.map((face) => {
    let settings = floor.rooms.find((r) => !taken.has(r.id) && contains(face.outline, r.anchor))
    if (!settings) {
      let n = 1
      while (usedNames.has(`Room ${n}`)) n++
      const anchor = interiorPoint(face.outline)
      settings = { id: `auto-${Math.round(anchor.x)}-${Math.round(anchor.y)}`, name: `Room ${n}`, anchor, floorId: null, wallId: null, ceilingId: null }
      usedNames.add(settings.name)
    }
    taken.add(settings.id)
    return { ...face, settings }
  })

  const rooms: Room[] = named.map((face) => {
    const inner = insetPolygon(face.outline, face.thickness.map((t) => t / 2))
    const holes = contours
      .filter((c) => c.outline.every((p) => contains(face.outline, p) && !face.outline.includes(p)))
      // Only structures standing directly in this room, not in a smaller room inside it.
      .filter((c) => !named.some((other) => other !== face && signedArea(other.outline) < signedArea(face.outline) && c.outline.every((p) => contains(other.outline, p) && !other.outline.includes(p))))
      .map((c) => insetPolygon(c.outline, c.thickness.map((t) => -t / 2)))
    return {
      settings: face.settings,
      outline: face.outline,
      inner,
      holes,
      areaM2: Math.max(0, Math.abs(signedArea(inner)) - holes.reduce((sum, h) => sum + Math.abs(signedArea(h)), 0)) / 1e6,
      perimeterMm: perimeter(inner) + holes.reduce((sum, h) => sum + perimeter(h), 0),
    }
  })

  const spans = edges.map((edge): WallSpan => {
    const { wall, from, to } = edge
    const length = wallLength(wall)
    const middle = lerp(wall.a, wall.b, (from + to) / 2 / length)
    const reach = scale(normalOf(unit(wall.a, wall.b)), wall.thickness / 2 + 30)
    return {
      wall,
      from,
      to,
      front: smallestAround(rooms, add(middle, reach))?.settings.id ?? null,
      back: smallestAround(rooms, add(middle, scale(reach, -1)))?.settings.id ?? null,
      loose: !closed.includes(edge),
    }
  })
  return { rooms, spans }
}

/** Openings whose middle sits in this span. */
export const openingsIn = (span: WallSpan, openings: readonly Opening[]) =>
  openings.filter((o) => o.wallId === span.wall.id && o.at >= span.from && o.at < span.to)

/** Moves the anchor of a room that got a smaller room drawn over it to the part that is still nearest its old size. */
function keepAnchors(floor: Floor, before: Floor): RoomSettings[] {
  const [now, old] = [analyzeFloor(floor).rooms, analyzeFloor(before).rooms]
  return floor.rooms.map((r) => {
    const was = old.find((o) => o.settings.id === r.id)
    const around = now.filter((room) => contains(room.outline, r.anchor))
    if (!was || around.length < 2) return r
    const [same] = around.toSorted((a, b) => Math.abs(a.areaM2 - was.areaM2) - Math.abs(b.areaM2 - was.areaM2))
    return { ...r, anchor: interiorPoint(same!.outline, same!.holes) }
  })
}

/**
 * Stores an entry for each new room and re-centres anchors, so finishes follow a room as its walls move.
 * `before` is the floor as it was, to tell which room is which when one ends up inside another.
 */
export function syncRooms(edited: Floor, before: Floor = edited): Floor {
  const floor = { ...edited, rooms: keepAnchors(edited, before) }
  const { rooms } = analyzeFloor(floor)
  const live = new Map(rooms.map((r) => [r.settings.id, r]))
  const kept = floor.rooms.map((r) => {
    const room = live.get(r.id)
    live.delete(r.id)
    return room ? { ...r, anchor: interiorPoint(room.outline, room.holes) } : r
  })
  return { ...floor, rooms: [...kept, ...[...live.values()].map((r) => ({ ...r.settings, id: newId('room') }))] }
}

export interface RoomQuantities {
  floorM2: number
  ceilingM2: number
  /** Wall faces minus doors and windows, plus both faces of walls that end inside the room. */
  wallM2: number
  volumeM3: number
}

export function roomQuantities(room: Room, analysis: FloorAnalysis, floor: Floor): RoomQuantities {
  const id = room.settings.id
  let wallMm2 = room.perimeterMm * floor.height
  for (const span of analysis.spans) {
    const sides = Number(span.front === id) + Number(span.back === id)
    if (!sides) continue
    // The perimeter has not counted the faces of a wall that ends inside the room.
    if (span.loose) wallMm2 += sides * (span.to - span.from) * floor.height
    wallMm2 -= sides * openArea(openingsIn(span, floor.openings), floor.height)
  }
  return {
    floorM2: room.areaM2,
    ceilingM2: room.areaM2,
    wallM2: Math.max(0, wallMm2) / 1e6,
    volumeM3: (room.areaM2 * floor.height) / 1000,
  }
}

/** Whether a person fits at `p`: clear of walls, or in a doorway. */
export function canStand(floor: Floor, p: Point, radius = 220): boolean {
  return floor.walls.every((wall) => {
    const hit = project(p, wall.a, wall.b)
    if (hit.distance > wall.thickness / 2 + radius) return true
    const along = hit.t * wallLength(wall)
    return floor.openings.some((o) => o.wallId === wall.id && o.type === 'door' && Math.abs(along - o.at) < o.width / 2 - radius / 2)
  })
}

/** A solid piece of a wall span, in mm along the wall and up from the floor. */
export interface WallPiece {
  from: number
  to: number
  bottom: number
  top: number
}

/** Cuts doors and windows out of a span. `reach` extends the outer ends so corners fill up. */
export function wallPieces(span: WallSpan, openings: readonly Opening[], height: number, reach: { a: number; b: number }): WallPiece[] {
  const start = span.from - (span.from === 0 ? reach.a : 0)
  const end = span.to + (Math.abs(span.to - wallLength(span.wall)) < 1 ? reach.b : 0)
  return openingStrips(openingsIn(span, openings), start, end, height).flatMap(({ from, to, gaps }) => {
    const edges = [0, ...gaps.flat(), height]
    return Array.from({ length: gaps.length + 1 }, (_, i) => ({ from, to, bottom: edges[2 * i]!, top: edges[2 * i + 1]! })).filter((p) => p.top > p.bottom)
  })
}

/** How far a wall runs past its ends to fill the corner it shares with other wall ends. */
export function cornerReach(wall: Wall, walls: readonly Wall[]): { a: number; b: number } {
  const d = unit(wall.a, wall.b)
  const at = (end: Point) =>
    Math.max(
      0,
      ...walls
        .filter((w) => w !== wall && Math.min(distance(w.a, end), distance(w.b, end)) < JOIN && Math.abs(cross(d, unit(w.a, w.b))) > 0.1)
        .map((w) => w.thickness / 2),
    )
  return { a: at(wall.a), b: at(wall.b) }
}
