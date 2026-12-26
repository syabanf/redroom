import { BREAKERS, FIXTURES, SIZES, SYSTEMS, type FixtureKind, type Size, type System } from './mepCatalog'
import { distance, intersect, project, type Point } from './geometry'
import type { Floor } from './design'
import type { Room } from './rooms'

export interface MepPoint extends Point {
  id: string
  kind: FixtureKind
  /** Connection height above the floor, in mm. */
  height: number
  /** Watt or HP, in the unit of its kind. Absent means the usual value. */
  rating?: number
}

/** A drawn line of pipe or cable. Runs join where their ends meet, or where an end lands on another run. */
export interface MepRun {
  id: string
  system: System
  points: Point[]
  height: number
  /** A size chosen by hand. Null follows the load. */
  size: string | null
  /** Group in the panel. Only light and power use it, and groups never join each other. */
  circuit: number
}

export interface Mep {
  points: MepPoint[]
  runs: MepRun[]
}

export const EMPTY_MEP: Mep = { points: [], runs: [] }
export const mepOf = (floor: Floor): Mep => floor.mep ?? EMPTY_MEP
export const isElectrical = (system: System) => system === 'light' || system === 'power'

/** Coordinates closer than this are the same joint. */
const TOUCH = 2
/** Connections of one fixture sit next to each other, so hot and cold never share a line. */
const PORT_GAP = 150
const VOLT = 220
const POWER_FACTOR = 0.8
/** HP an air conditioner needs per m², from 500 BTU/h per m² and 9,000 BTU/h per HP. */
const PK_PER_M2 = 500 / 9000
/** Floor area one 12 W downlight brings to about 150 lux. */
const M2_PER_LAMP = 4

export const ratingOf = (point: MepPoint) => point.rating ?? FIXTURES[point.kind].rating?.usual ?? 0
export const wattOf = (point: MepPoint) => ratingOf(point) * (FIXTURES[point.kind].rating?.watt ?? 0)
export const systemsOf = (kind: FixtureKind) => SYSTEMS.filter((s) => s in FIXTURES[kind].ports)
export const feeds = (kind: FixtureKind, system: System) => FIXTURES[kind].source?.includes(system) ?? false

export function portOf(point: MepPoint, system: System): Point {
  const systems = systemsOf(point.kind)
  return { x: point.x + (systems.indexOf(system) - (systems.length - 1) / 2) * PORT_GAP, y: point.y }
}

/** Names like WC-1 and L-4, numbered per kind in the order they were placed. */
export function tagOf(mep: Mep, point: MepPoint): string {
  return `${FIXTURES[point.kind].tag}-${mep.points.filter((p) => p.kind === point.kind).indexOf(point) + 1}`
}

function demandOf(mep: Mep, point: MepPoint, system: System): number {
  if (feeds(point.kind, system)) return 0
  // A heater draws as much cold water as the hot taps behind it use.
  if (point.kind === 'heater' && system === 'cold') return mep.points.reduce((sum, p) => sum + (feeds(p.kind, 'hot') ? 0 : (FIXTURES[p.kind].ports.hot ?? 0)), 0)
  if (isElectrical(system)) return wattOf(point)
  return system === 'ac' ? ratingOf(point) : FIXTURES[point.kind].ports[system]!
}

export interface NetEdge {
  run: MepRun
  a: Point
  b: Point
  /** Fixture units, watts, HP or heads that pass through this stretch. */
  demand: number
  size: Size
  /** The load is above the largest size, or above the size chosen by hand. */
  overloaded: boolean
}

export interface Network {
  edges: NetEdge[]
  /** Fixtures with a path to a source of this system. */
  connected: Set<string>
  open: MepPoint[]
}

function sizeFor(run: MepRun, demand: number, kinds: ReadonlySet<FixtureKind>): Pick<NetEdge, 'size' | 'overloaded'> {
  const sizes = SIZES[run.system]
  // A closet needs a 4 inch drain however little water it adds.
  const enough = sizes.filter((s) => run.system !== 'waste' || !kinds.has('toilet') || s.max >= SIZES.waste.at(-1)!.max)
  const size = sizes.find((s) => s.name === run.size) ?? enough.find((s) => s.max >= demand) ?? sizes.at(-1)!
  return { size, overloaded: demand > size.max || !enough.includes(size) }
}

/** Splits the runs of one system at their joints and works out what each stretch carries. */
export function networkOf(mep: Mep, system: System): Network {
  const ports = mep.points.filter((p) => system in FIXTURES[p.kind].ports).map((point) => ({ point, at: portOf(point, system) }))
  const runs = mep.runs.filter((r) => r.system === system)
  const edges: NetEdge[] = []
  const connected = new Set<string>()

  for (const circuit of new Set(runs.map((r) => (isElectrical(system) ? r.circuit : 0)))) {
    const mine = isElectrical(system) ? runs.filter((r) => r.circuit === circuit) : runs
    const nodes: Point[] = []
    const nodeAt = (p: Point) => {
      const found = nodes.findIndex((n) => distance(n, p) <= TOUCH)
      return found >= 0 ? found : nodes.push(p) - 1
    }
    for (const run of mine) run.points.forEach(nodeAt)
    const here = ports.map((p) => ({ ...p, node: nodeAt(p.at) }))
    const links = mine.flatMap((run) => run.points.slice(1).flatMap((b, i) => {
      const a = run.points[i]!
      const stops = nodes.flatMap((n, node) => {
        const hit = project(n, a, b)
        return hit.distance <= TOUCH ? [{ node, along: distance(a, hit.point) }] : []
      }).sort((p, q) => p.along - q.along)
      return stops.slice(1).map((s, k) => ({ run, from: stops[k]!.node, to: s.node }))
    }))
    const next = nodes.map((): number[] => [])
    links.forEach((l, i) => {
      next[l.from]!.push(i)
      next[l.to]!.push(i)
    })
    const reach = (starts: readonly number[], without = -1) => {
      const seen = new Set(starts)
      const queue = [...starts]
      for (let n = queue.pop(); n !== undefined; n = queue.pop()) {
        for (const i of next[n]!) {
          if (i === without) continue
          const other = links[i]!.from === n ? links[i]!.to : links[i]!.from
          if (!seen.has(other)) {
            seen.add(other)
            queue.push(other)
          }
        }
      }
      return seen
    }
    const sources = here.filter((p) => feeds(p.point.kind, system)).map((p) => p.node)
    const fed = reach(sources)
    for (const p of here) if (fed.has(p.node) && next[p.node]!.length) connected.add(p.point.id)
    links.forEach((link, i) => {
      const whole = reach([link.from])
      const kept = reach(sources, i)
      const group = here.filter((p) => whole.has(p.node))
      // A stretch in a loop, or without a source yet, is sized for everything around it.
      const load = fed.has(link.from) && !(kept.has(link.from) && kept.has(link.to)) ? group.filter((p) => !kept.has(p.node)) : group
      const demand = load.reduce((sum, p) => sum + demandOf(mep, p.point, system), 0)
      edges.push({ run: link.run, a: nodes[link.from]!, b: nodes[link.to]!, demand, ...sizeFor(link.run, demand, new Set(load.map((p) => p.point.kind))) })
    })
  }
  return { edges, connected, open: ports.map((p) => p.point).filter((p) => !connected.has(p.id)) }
}

/** Where a line ends while drawing: a connection first, then an existing run, then straight on from `from`. */
export function snapRun(mep: Mep, system: System, circuit: number, p: Point, reach: number, from: Point | null): { point: Point; joined: boolean } {
  const near = mep.points.filter((q) => system in FIXTURES[q.kind].ports).map((q) => portOf(q, system)).sort((a, b) => distance(a, p) - distance(b, p))[0]
  if (near && distance(near, p) < reach) return { point: near, joined: true }
  const d = from && { x: Math.abs(p.x - from.x), y: Math.abs(p.y - from.y) }
  const straight = !from || !d ? p : d.x < d.y * 0.12 ? { x: from.x, y: p.y } : d.y < d.x * 0.12 ? { x: p.x, y: from.y } : p
  const hit = mep.runs
    .filter((r) => r.system === system && (!isElectrical(system) || r.circuit === circuit))
    .flatMap((r) => r.points.slice(1).map((b, i) => project(straight, r.points[i]!, b)))
    .sort((a, b) => a.distance - b.distance)[0]
  if (hit && hit.distance < reach) return { point: hit.point, joined: true }
  const round = (v: number, fixed?: number) => (v === fixed ? v : Math.round(v / 10) * 10)
  return { point: { x: round(straight.x, from?.x), y: round(straight.y, from?.y) }, joined: false }
}

/** Moves a fixture and the line ends attached to it. */
export function movePoint(mep: Mep, id: string, to: Point): Mep {
  const point = mep.points.find((p) => p.id === id)!
  const shift = { x: to.x - point.x, y: to.y - point.y }
  return {
    points: mep.points.map((p) => (p.id === id ? { ...p, ...to } : p)),
    runs: mep.runs.map((r) => {
      if (!(r.system in FIXTURES[point.kind].ports)) return r
      const port = portOf(point, r.system)
      return { ...r, points: r.points.map((q) => (distance(q, port) <= TOUCH ? { x: q.x + shift.x, y: q.y + shift.y } : q)) }
    }),
  }
}

/** Follows the plan when its scale is corrected. Line ends stay on the connections, whose spacing does not scale. */
export function scaleMep(mep: Mep, k: number, about: Point): Mep {
  const move = <T extends Point>(p: T): T => ({ ...p, x: about.x + (p.x - about.x) * k, y: about.y + (p.y - about.y) * k })
  return {
    points: mep.points.map(move),
    runs: mep.runs.map((r) => ({
      ...r,
      points: r.points.map((q) => {
        const host = mep.points.find((p) => r.system in FIXTURES[p.kind].ports && distance(portOf(p, r.system), q) <= TOUCH)
        return host ? portOf(move(host), r.system) : move(q)
      }),
    })),
  }
}

/** Heights are given from the floor, or from the ceiling when negative. */
export const heightIn = (floor: Floor, height: number) => (height < 0 ? floor.height + height : height)

/** How many outlets or lamps share one breaker when Redroom draws the lines. Heavy machines get their own. */
const PER_CIRCUIT = { light: 10, power: 5 }

/** Connects every loose fixture of a system to its source with right-angled lines that cross few walls. */
export function autoRoute(floor: Floor, system: System, newId: () => string): Mep {
  const mep = mepOf(floor)
  const sources = mep.points.filter((p) => feeds(p.kind, system))
  if (sources.length === 0) {
    const kinds = Object.values(FIXTURES).filter((f) => f.source?.includes(system)).map((f) => f.label.toLowerCase())
    throw new Error(`Place a ${kinds.join(' or ')} first as the source.`)
  }
  const start = portOf(sources[0]!, system)
  const network = networkOf(mep, system)
  const loose = network.open
    .filter((p) => !feeds(p.kind, system))
    .map((point) => ({ point, at: portOf(point, system) }))
    .sort((a, b) => distance(a.at, start) - distance(b.at, start))
  if (loose.length === 0) throw new Error('Every point in this system is already connected.')

  let circuit = Math.max(0, ...mep.runs.filter((r) => r.system === system).map((r) => r.circuit))
  let shared = 0
  const added: MepRun[] = []
  // Pipes may tee into any stretch that has water. A cable starts a fresh group at the panel.
  let targets: [Point, Point][] = isElectrical(system) ? [] : network.edges.filter((e) => !loose.some((l) => distance(l.at, e.a) <= TOUCH || distance(l.at, e.b) <= TOUCH)).map((e) => [e.a, e.b])
  const crossings = (path: readonly Point[]) => path.slice(1).reduce((sum, b, i) => sum + floor.walls.filter((w) => intersect(path[i]!, b, w.a, w.b)).length, 0)

  for (const { point, at } of loose) {
    let group = 0
    if (isElectrical(system)) {
      const alone = wattOf(point) >= 600
      if (alone || shared === 0 || shared >= PER_CIRCUIT[system as 'light' | 'power']) {
        circuit++
        shared = alone ? 0 : 1
        targets = []
      } else shared++
      group = circuit
    }
    const hits = [...sources.map((s) => portOf(s, system)), ...targets.map(([a, b]) => project(at, a, b).point)]
    const end = hits.sort((a, b) => distance(a, at) - distance(b, at))[0]!
    if (distance(end, at) <= TOUCH) continue
    const straight = Math.abs(end.x - at.x) <= TOUCH || Math.abs(end.y - at.y) <= TOUCH
    const paths = straight ? [[at, end]] : [[at, { x: at.x, y: end.y }, end], [at, { x: end.x, y: at.y }, end]]
    const points = paths.sort((a, b) => crossings(a) - crossings(b))[0]!
    added.push({ id: newId(), system, points, height: heightIn(floor, RUN_HEIGHT[system]), size: null, circuit: group })
    targets.push(...points.slice(1).map((b, i): [Point, Point] => [points[i]!, b]))
  }
  return { ...mep, runs: [...mep.runs, ...added] }
}

/** Where a new line runs: above the floor, or below the ceiling when negative. */
export const RUN_HEIGHT: Record<System, number> = { cold: 300, hot: 400, waste: 60, light: -150, power: -200, ac: -300, fire: -100 }

export interface Circuit {
  system: 'light' | 'power'
  number: number
  points: MepPoint[]
  watt: number
  ampere: number
  /** Null when no listed breaker is large enough. */
  breaker: number | null
  cable: string
}

/** The panel schedule: one row per group that leaves the panel. */
export function circuitsOf(mep: Mep): Circuit[] {
  return (['light', 'power'] as const).flatMap((system) => {
    const { connected } = networkOf(mep, system)
    const numbers = [...new Set(mep.runs.filter((r) => r.system === system).map((r) => r.circuit))].sort((a, b) => a - b)
    return numbers.map((number): Circuit => {
      const lines = mep.runs.filter((r) => r.system === system && r.circuit === number).flatMap((r) => r.points.slice(1).map((b, i) => [r.points[i]!, b] as const))
      const points = mep.points.filter((p) => connected.has(p.id) && system in FIXTURES[p.kind].ports && !feeds(p.kind, system) && lines.some(([a, b]) => project(portOf(p, system), a, b).distance <= TOUCH))
      const watt = points.reduce((sum, p) => sum + wattOf(p), 0)
      const ampere = watt / (VOLT * POWER_FACTOR)
      const breaker = BREAKERS.find((b) => b >= ampere && (system === 'light' || b >= 10)) ?? null
      return { system, number, points, watt, ampere, breaker, cable: (SIZES[system].find((s) => s.max >= watt) ?? SIZES[system].at(-1)!).name }
    })
  })
}

/** PLN connection steps in VA. */
const SUPPLY = [450, 900, 1300, 2200, 3500, 4400, 5500, 6600, 7700, 10_600, 13_200, 16_500, 23_000, 33_000, 41_500, 53_000]
/** Homes and small offices rarely run more than this share of their load at once. */
const DEMAND_FACTOR = 0.6

export function supplyFor(watt: number): number | null {
  const va = (watt * DEMAND_FACTOR) / POWER_FACTOR
  return SUPPLY.find((s) => s >= va) ?? null
}

export interface RoomNeed {
  room: Room
  lamps: number
  lampsNeeded: number
  pk: number
  pkNeeded: number
}

/** Lamps and cooling each room has next to what its area asks for. */
export function roomNeeds(rooms: readonly Room[], mep: Mep, inside: (room: Room, p: Point) => boolean): RoomNeed[] {
  return rooms.map((room) => {
    const here = mep.points.filter((p) => inside(room, p))
    return {
      room,
      lamps: here.filter((p) => p.kind === 'lamp').length,
      lampsNeeded: Math.max(1, Math.ceil(room.areaM2 / M2_PER_LAMP)),
      pk: here.filter((p) => p.kind === 'ac').reduce((sum, p) => sum + ratingOf(p), 0),
      pkNeeded: Math.max(0.5, Math.ceil(room.areaM2 * PK_PER_M2 * 2) / 2),
    }
  })
}

export interface MepQuantity {
  key: string
  name: string
  note: string
  qty: number
  unit: string
  material: number
  labor: number
}

/** The pipes or cables of one system, each with the fixtures whose vertical drop hangs on it. A fixture drops once, however many pipes meet there. */
export function edgesWithDrops(mep: Mep, system: System): { edge: NetEdge; drops: MepPoint[] }[] {
  const ports = mep.points.filter((p) => system in FIXTURES[p.kind].ports).map((point) => ({ point, at: portOf(point, system) }))
  const dropped = new Set<string>()
  return networkOf(mep, system).edges.map((edge) => {
    const drops = ports.filter(({ point, at }) => !dropped.has(point.id) && Math.abs(point.height - edge.run.height) > 1 && [edge.a, edge.b].some((end) => distance(end, at) <= TOUCH)).map((p) => p.point)
    for (const p of drops) dropped.add(p.id)
    return { edge, drops }
  })
}

/** Metres per size, with the vertical drops to each fixture, and the connection points. */
export function mepQuantities(floor: Floor): MepQuantity[] {
  const mep = mepOf(floor)
  const lines: MepQuantity[] = mep.points.map((p) => ({ key: `mep:${p.kind}`, name: `${FIXTURES[p.kind].label} point`, note: 'Connection point, without the item', qty: 1, unit: 'point', material: FIXTURES[p.kind].material, labor: FIXTURES[p.kind].labor }))
  for (const system of SYSTEMS) {
    for (const { edge, drops } of edgesWithDrops(mep, system)) {
      const down = drops.reduce((sum, p) => sum + Math.abs(p.height - edge.run.height), 0)
      lines.push({ key: `mep:${system}:${edge.size.name}`, name: `${SYSTEM_WORK[system]} ${edge.size.name}`, note: 'Includes fittings and clamps', qty: (distance(edge.a, edge.b) + down) / 1000, unit: 'm', material: edge.size.material, labor: edge.size.labor })
    }
  }
  return lines
}

const SYSTEM_WORK: Record<System, string> = { cold: 'Cold water pipe', hot: 'Hot water pipe', waste: 'Waste pipe', light: 'Lighting cable', power: 'Outlet cable', ac: 'AC refrigerant pipe', fire: 'Sprinkler pipe' }

/** Shapes in the furniture catalog that need a connection. */
const FROM_SHAPE: Record<string, FixtureKind> = { toilet: 'toilet', basin: 'basin', bathtub: 'shower', downlight: 'lamp', pendant: 'lamp', fridge: 'outlet', 'floor-lamp': 'outlet' }

/** Connection points for the sanitary ware, lamps and appliances already placed in the design. */
export function pointsFromItems(floor: Floor, shapeOf: (assetId: string | null) => string | undefined, newId: () => string): MepPoint[] {
  const mep = mepOf(floor)
  return floor.items.flatMap((item): MepPoint[] => {
    const kind = FROM_SHAPE[shapeOf(item.assetId) ?? '']
    if (!kind || mep.points.some((p) => p.kind === kind && distance(p, item) < 200)) return []
    return [{ id: newId(), kind, x: Math.round(item.x), y: Math.round(item.y), height: heightIn(floor, FIXTURES[kind].height) }]
  })
}
