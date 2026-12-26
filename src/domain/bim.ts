import { blockQuantities, blocksOf, blockSize, type Block } from './blocks'
import { CATEGORY_LABEL, type Asset, type Catalog } from './catalog'
import { footprint, openArea, openHeight, OPENING_LABEL, wallLength, type Design, type Floor, type Wall } from './design'
import { add, boundsOf, distance, normalOf, scale, subtract, unit, type Point, type Point3 } from './geometry'
import { layerOfItem, type LayerId } from './layers'
import { DEMAND_UNIT, FIXTURES, SYSTEM_LABEL, SYSTEMS, type FixtureKind, type System } from './mepCatalog'
import { edgesWithDrops, mepOf, portOf, systemsOf, tagOf } from './mep'
import { analyzeFloor, cornerReach, roomQuantities, wallPieces } from './rooms'

/** Thickness of the floor slab between two levels. */
export const SLAB = 150
/** A door this wide has no leaf: it is an open passage. */
const PASSAGE = 1300
const CEILING_BOARD = 12

/** Upright block over a plan outline. Heights count from the ground level of the building. */
export interface Prism {
  kind: 'prism'
  outline: Point[]
  holes: Point[][]
  bottom: number
  top: number
}
export interface Tube {
  kind: 'tube'
  a: Point3
  b: Point3
  radius: number
}
export type Solid = Prism | Tube

export type Category = 'wall' | 'door' | 'window' | 'slab' | 'ceiling' | 'space' | 'shape' | 'furniture' | 'fixture' | 'pipe'
export const CATEGORY: Record<Category, string> = {
  wall: 'Wall', door: 'Door', window: 'Window', slab: 'Floor slab', ceiling: 'Ceiling', space: 'Room', shape: 'Modeled shape', furniture: 'Furniture', fixture: 'MEP point', pipe: 'Pipes and cables',
}
export const CATEGORIES = Object.keys(CATEGORY) as Category[]

/** One thing in the building, with what it is, where it is and how much of it there is. */
export interface BimElement {
  id: string
  /** The wall, item, point or run in the design this came from. A run yields several elements. */
  sourceId: string
  category: Category
  /** Shared by equal parts, such as D1 for every 900 × 2100 door. MEP points have their own number. */
  mark: string
  name: string
  size: string
  levelId: string
  layer: LayerId | null
  system?: System
  solids: Solid[]
  /** A wall before its openings are cut, or the hole a door or window needs. */
  uncut?: Prism
  /** Wall a door or window sits in. */
  hostId?: string
  external?: boolean
  asset?: Asset['category'] | 'cabinet'
  fixture?: FixtureKind
  color?: string
  /** Millimetres, m² and m³. */
  length?: number
  thickness?: number
  area?: number
  volume?: number
  facts: [string, string][]
}

export interface Level {
  id: string
  name: string
  elevation: number
  height: number
}
interface GridLine {
  tag: string
  at: number
}
export interface BimModel {
  levels: Level[]
  /** Lettered lines at fixed x, numbered lines at fixed y. */
  grids: { x: GridLine[]; y: GridLine[] }
  elements: BimElement[]
  bounds: ReturnType<typeof boundsOf>
  /** Top of the highest level. */
  top: number
}

export function levelsOf(floors: readonly Floor[]): Level[] {
  let elevation = 0
  return floors.map((f) => {
    const level = { id: f.id, name: f.name, elevation, height: f.height }
    elevation += f.height + SLAB
    return level
  })
}

const mm = (n: number) => `${Math.round(n).toLocaleString('en-GB')} mm`
const amount = (n: number, name: string) => `${n.toLocaleString('en-GB', { maximumFractionDigits: 2 })} ${name}`
const prism = (outline: Point[], bottom: number, top: number, holes: Point[][] = []): Prism => ({ kind: 'prism', outline, holes, bottom, top })

/** Plan rectangle along a wall, between two distances from its end `a`. */
function strip(wall: Wall, from: number, to: number, thickness: number): Point[] {
  const d = unit(wall.a, wall.b)
  const off = scale(normalOf(d), thickness / 2)
  const [p, q] = [add(wall.a, scale(d, from)), add(wall.a, scale(d, to))]
  return [add(p, off), add(q, off), subtract(q, off), subtract(p, off)]
}

const letters = (i: number): string => (i < 26 ? '' : letters(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26))

/** Walls shorter than this get no grid line, and lines closer than this share one. */
const GRID_WALL = 1500
const GRID_GAP = 900

/** Grid lines through the straight walls of all levels. */
function gridsOf(floors: readonly Floor[]): BimModel['grids'] {
  const lines = (along: 'x' | 'y', across: 'x' | 'y') => {
    const at = floors
      .flatMap((f) => f.walls.filter((w) => wallLength(w) >= GRID_WALL && Math.abs(w.a[along] - w.b[along]) < 1).map((w) => ({ at: w.a[along], length: Math.abs(w.a[across] - w.b[across]) })))
      .toSorted((a, b) => b.length - a.length)
      .reduce<number[]>((kept, l) => (kept.some((k) => Math.abs(k - l.at) < GRID_GAP) ? kept : [...kept, l.at]), [])
    return at.toSorted((a, b) => a - b)
  }
  return {
    x: lines('x', 'y').map((at, i) => ({ tag: letters(i), at })),
    y: lines('y', 'x').map((at, i) => ({ tag: String(i + 1), at })),
  }
}

function structure(floor: Floor, base: number, catalog: Catalog): BimElement[] {
  const analysis = analyzeFloor(floor)
  const material = (id: string | null) => catalog.materials.find((m) => m.id === id)
  const levelId = floor.id

  const walls = floor.walls.map((wall): BimElement => {
    const reach = cornerReach(wall, floor.walls)
    const spans = analysis.spans.filter((s) => s.wall.id === wall.id)
    const pieces = spans.flatMap((s) => wallPieces(s, floor.openings, floor.height, reach))
    const length = wallLength(wall)
    const area = Math.max(0, length * floor.height - openArea(floor.openings.filter((o) => o.wallId === wall.id), floor.height)) / 1e6
    const external = spans.some((s) => !s.front || !s.back)
    return {
      id: wall.id, sourceId: wall.id, category: 'wall', mark: '', name: `${wall.kind === 'new' ? 'New' : 'Existing'} wall`, size: mm(wall.thickness), levelId, layer: 'walls',
      solids: pieces.map((p) => prism(strip(wall, p.from, p.to, wall.thickness), base + p.bottom, base + p.top)),
      uncut: prism(strip(wall, -reach.a, length + reach.b, wall.thickness), base, base + floor.height),
      external, length, thickness: wall.thickness, area, volume: (area * wall.thickness) / 1000,
      facts: [['Length', mm(length)], ['Thickness', mm(wall.thickness)], ['Height', mm(floor.height)], ['Net area', amount(area, 'm²')], ['Volume', amount((area * wall.thickness) / 1000, 'm³')], ['Position', external ? 'Exterior wall' : 'Interior wall']],
    }
  })

  const openings = floor.openings.flatMap((o): BimElement[] => {
    const wall = floor.walls.find((w) => w.id === o.wallId)
    // A lowered ceiling can end below an opening. Nothing of it is left to build then.
    const height = openHeight(o, floor.height)
    if (!wall || height === 0) return []
    const [from, to] = [o.at - o.width / 2, o.at + o.width / 2]
    const [bottom, top] = [base + o.sill, base + o.sill + height]
    const passage = o.type === 'door' && o.width >= PASSAGE
    return [{
      id: o.id, sourceId: o.id, category: o.type, mark: '', name: passage ? 'Opening without door' : OPENING_LABEL[o.type], size: `${Math.round(o.width)} × ${Math.round(o.height)}`, levelId, layer: 'openings', hostId: wall.id,
      solids: passage ? [] : [prism(strip(wall, from, to, 50), bottom, top)],
      uncut: prism(strip(wall, from, to, wall.thickness + 40), bottom, top),
      length: o.width, area: (o.width * o.height) / 1e6,
      facts: [['Width', mm(o.width)], ['Height', mm(o.height)], ['Sill height', mm(o.sill)], ['Status', o.kind === 'new' ? 'New' : 'Existing']],
    }]
  })

  const rooms = analysis.rooms.flatMap((room): BimElement[] => {
    const { id, name, floorId, ceilingId, wallId } = room.settings
    const { floorM2, volumeM3 } = roomQuantities(room, analysis, floor)
    const [finish, ceiling] = [material(floorId), material(ceilingId)]
    const shared = { sourceId: id, mark: '', levelId, area: floorM2 }
    return [
      { ...shared, id: `${id}-slab`, category: 'slab', name: `Floor ${finish?.name ?? 'without material'}`, size: mm(SLAB), layer: null, color: finish?.color, volume: (floorM2 * SLAB) / 1000, solids: [prism(room.outline, base - SLAB, base, room.holes)], facts: [['Room', name], ['Material', finish?.name ?? 'Not chosen yet'], ['Area', amount(floorM2, 'm²')], ['Thickness', mm(SLAB)]] },
      ...(ceiling ? [{ ...shared, id: `${id}-ceiling`, category: 'ceiling' as const, name: `Ceiling ${ceiling.name}`, size: mm(CEILING_BOARD), layer: 'ceiling' as const, color: ceiling.color, solids: [prism(room.inner, base + floor.height - CEILING_BOARD, base + floor.height, room.holes)], facts: [['Room', name], ['Material', ceiling.name], ['Area', amount(floorM2, 'm²')]] as [string, string][] }] : []),
      { ...shared, id, category: 'space', name, size: amount(floorM2, 'm²'), layer: 'labels', volume: volumeM3, solids: [prism(room.inner, base, base + floor.height, room.holes)], facts: [['Area', amount(floorM2, 'm²')], ['Volume', amount(volumeM3, 'm³')], ['Floor', finish?.name ?? 'Not chosen yet'], ['Wall', material(wallId)?.name ?? 'Not chosen yet'], ['Ceiling', ceiling?.name ?? 'Not chosen yet']] },
    ]
  })
  return [...walls, ...openings, ...rooms]
}

function contents(floor: Floor, base: number, catalog: Catalog): BimElement[] {
  return floor.items.map((item): BimElement => {
    const asset = catalog.assets.find((a) => a.id === item.assetId)
    const finish = catalog.materials.find((m) => m.id === item.finishId)
    return {
      id: item.id, sourceId: item.id, category: 'furniture', mark: '', name: item.name, size: [item.w, item.d, item.h].map(Math.round).join(' × '), levelId: floor.id, layer: layerOfItem(item), asset: asset?.category ?? 'cabinet', color: finish?.color ?? asset?.color,
      solids: [prism(footprint(item), base + item.elevation, base + item.elevation + item.h)],
      facts: [['Group', asset ? CATEGORY_LABEL[asset.category] : 'Custom furniture'], ['Size', `${[item.w, item.d, item.h].map(Math.round).join(' × ')} mm`], ['Elevation', mm(item.elevation)], ...(asset ? [['SKU', asset.sku], ['Supplier', asset.supplier]] as [string, string][] : []), ...(finish ? [['Finish', finish.name]] as [string, string][] : [])],
    }
  })
}

function shapes(floor: Floor, base: number, catalog: Catalog): BimElement[] {
  // A flat face has nothing to build yet.
  const blocks = blocksOf(floor).filter((b) => b.height > 0)
  return blocks.map((b: Block): BimElement => {
    const { w, d, h } = blockSize([b])
    const { surfaceM2, volumeM3 } = blockQuantities(b, blocks)
    const finish = catalog.materials.find((m) => m.id === b.materialId)
    return {
      id: b.id, sourceId: b.id, category: 'shape', mark: '', name: b.name, size: [w, d, h].map(Math.round).join(' × '), levelId: floor.id, layer: 'blocks', color: finish?.color ?? b.color, area: surfaceM2, volume: volumeM3,
      solids: [prism(b.outline, base + b.bottom, base + b.bottom + b.height, b.holes)],
      facts: [['Size', `${[w, d, h].map(Math.round).join(' × ')} mm`], ['Elevation', mm(b.bottom)], ['Surface', amount(surfaceM2, 'm²')], ['Volume', amount(volumeM3, 'm³')], ...(finish ? [['Finish', finish.name]] as [string, string][] : [])],
    }
  })
}

function services(floor: Floor, base: number): BimElement[] {
  const mep = mepOf(floor)
  const levelId = floor.id
  const pipes = SYSTEMS.flatMap((system) => {
    return edgesWithDrops(mep, system).flatMap(({ edge: e, drops }, i): BimElement[] => {
      const segment = (id: string, a: Point3, b: Point3, extra: [string, string][]): BimElement => {
        const length = Math.hypot(distance(a, b), a.z - b.z)
        return {
          id, sourceId: e.run.id, category: 'pipe', mark: '', name: SYSTEM_LABEL[system], size: e.size.name, levelId, layer: system, system,
          solids: [{ kind: 'tube', a, b, radius: e.size.diameter / 2 }], length,
          facts: [['System', SYSTEM_LABEL[system]], ['Size', e.size.name], ['Outer diameter', mm(e.size.diameter)], ['Length', mm(length)], ['Load', amount(e.demand, DEMAND_UNIT[system])], ['Centerline elevation', mm(e.run.height)], ...extra],
        }
      }
      const z = base + e.run.height
      return [
        segment(`${e.run.id}-${i}`, { ...e.a, z }, { ...e.b, z }, []),
        ...drops.map((p) => {
          const [at, tag] = [portOf(p, system), tagOf(mep, p)]
          return segment(`${e.run.id}-${i}-${tag}`, { ...at, z }, { ...at, z: base + p.height }, [['Leads to', tag]])
        }),
      ]
    })
  })
  const points = mep.points.map((p): BimElement => {
    const { label, size: [w, d, h] } = FIXTURES[p.kind]
    // Tall risers stand on the floor. Everything else is centred on its connection.
    const middle = base + (h > 1000 ? h / 2 : p.height)
    const systems = systemsOf(p.kind)
    return {
      id: p.id, sourceId: p.id, category: 'fixture', mark: tagOf(mep, p), name: label, size: `${w} × ${d} × ${h}`, levelId, layer: systems[0]!, system: systems[0], fixture: p.kind,
      solids: [prism(footprint({ x: p.x, y: p.y, w, d, rotation: 0 }), middle - h / 2, middle + h / 2)],
      facts: [['Number', tagOf(mep, p)], ['System', systems.map((s) => SYSTEM_LABEL[s]).join(', ')], ['Connection height', mm(p.height)]],
    }
  })
  return [...pipes, ...points]
}

const MARK: Record<Exclude<Category, 'fixture'>, string> = { wall: 'WL', door: 'D', window: 'W', slab: 'FS', ceiling: 'C', space: 'R', shape: 'S', furniture: 'F', pipe: 'M' }

/** Gives equal parts the same mark, numbered in the order they first appear. */
function marked(elements: BimElement[]): BimElement[] {
  const types = new Map<Category, string[]>()
  return elements.map((e) => {
    if (e.category === 'fixture') return e
    const known = types.get(e.category) ?? []
    // Two rooms with the same name and size are still two rooms.
    const type = e.category === 'space' ? e.id : `${e.name}|${e.size}`
    if (!known.includes(type)) types.set(e.category, [...known, type])
    return { ...e, mark: `${MARK[e.category]}${types.get(e.category)!.indexOf(type) + 1}` }
  })
}

/** Turns a design into building elements. Every BIM view, the clash check and the IFC file read this one list. */
export function buildModel(design: Design, catalog: Catalog): BimModel {
  const levels = levelsOf(design.floors)
  const elements = design.floors.flatMap((floor, i) => {
    const base = levels[i]!.elevation
    return [...structure(floor, base, catalog), ...contents(floor, base, catalog), ...shapes(floor, base, catalog), ...services(floor, base)]
  })
  const corners = elements.filter((e) => e.category !== 'space').flatMap((e) => e.solids.flatMap((s) => (s.kind === 'prism' ? s.outline : [s.a, s.b])))
  const last = levels.at(-1)
  return { levels, grids: gridsOf(design.floors), elements: marked(elements), bounds: boundsOf(corners.length ? corners : [{ x: 0, y: 0 }, { x: 8000, y: 6000 }]), top: last ? last.elevation + last.height : 0 }
}

interface ScheduleRow {
  key: string
  level: string
  mark: string
  name: string
  size: string
  count: number
  length: number
  area: number
  ids: string[]
}

/** Counts equal elements per level, like a door or window schedule. */
export function scheduleOf(model: BimModel, category: Category): ScheduleRow[] {
  const rows = new Map<string, ScheduleRow>()
  for (const e of model.elements) {
    if (e.category !== category) continue
    // Points carry their own number, so they group by what they are.
    const mark = e.category === 'fixture' ? FIXTURES[e.fixture!].tag : e.mark
    const key = `${e.levelId}|${mark}`
    const row = rows.get(key) ?? { key, level: model.levels.find((l) => l.id === e.levelId)!.name, mark, name: e.name, size: e.size, count: 0, length: 0, area: 0, ids: [] }
    rows.set(key, { ...row, count: row.count + 1, length: row.length + (e.length ?? 0), area: row.area + (e.area ?? 0), ids: [...row.ids, e.id] })
  }
  return [...rows.values()]
}
