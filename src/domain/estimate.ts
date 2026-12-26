import { BLOCK_UNIT, blockQuantities, blocksOf } from './blocks'
import { BOARD, buildCabinet, CABINET_LABEL, nestParts, type CabinetBuild, type SheetLayout } from './cabinet'
import type { Catalog, Material } from './catalog'
import { openArea, OPENING_LABEL, wallLength, type Design, type PlacedItem } from './design'
import { mepQuantities } from './mep'
import { analyzeFloor, roomQuantities } from './rooms'

export interface Rates {
  /** Ratio of direct cost. */
  overhead: number
  /** Ratio of the selling price, not of cost. */
  margin: number
  tax: number
}

export type CostGroup = 'structure' | 'finishing' | 'custom' | 'furniture' | 'mep'

export const GROUP_LABEL: Record<CostGroup, string> = {
  structure: 'Civil works',
  finishing: 'Floor, wall and ceiling finishes',
  custom: 'Custom furniture',
  furniture: 'Furniture and fittings',
  mep: 'Plumbing, electrical and HVAC',
}
export const COST_GROUPS = Object.keys(GROUP_LABEL) as CostGroup[]

export interface CostLine {
  /** Stable across edits, so two versions of a design can be compared line by line. */
  key: string
  group: CostGroup
  name: string
  note: string
  qty: number
  unit: string
  /** Cost per unit. */
  material: number
  labor: number
  cost: number
  /** What the client pays for the line, before tax. */
  price: number
  supplier: string
  leadDays: number
  /** Placed items behind the line. */
  itemIds: string[]
}

export interface Estimate {
  lines: CostLine[]
  material: number
  labor: number
  direct: number
  overhead: number
  margin: number
  subtotal: number
  tax: number
  total: number
  areaM2: number
}

const NEW_WALL = { material: 145_000, labor: 95_000 }
const NEW_OPENING = { door: { material: 1_450_000, labor: 350_000 }, window: { material: 1_150_000, labor: 275_000 } }

const round2 = (value: number) => Math.round(value * 100) / 100

/** Turns direct cost into the client price: overhead on top, then margin as a share of the price. */
export const sellingFactor = (rates: Rates) => (1 + rates.overhead) / (1 - rates.margin)

export function finishFor(item: PlacedItem, catalog: Catalog): Material | undefined {
  const id = item.cabinet?.finishId ?? item.finishId
  return id ? catalog.materials.find((m) => m.id === id) : undefined
}

/** Direct cost of one placed object. */
export function itemCost(item: PlacedItem, catalog: Catalog): { material: number; labor: number } {
  const finish = finishFor(item, catalog)
  if (item.cabinet) {
    const { cost } = buildCabinet(item.cabinet, finish, catalog.workshop)
    return { material: cost.material, labor: cost.labor }
  }
  const asset = catalog.assets.find((a) => a.id === item.assetId)
  if (!asset) return { material: 0, labor: 0 }
  return { material: Math.round(asset.price * (1 + (finish?.upcharge ?? 0))), labor: asset.installCost }
}

type Draft = Omit<CostLine, 'cost' | 'price'>

/** The whole design as a priced bill of quantities. */
export function estimate(design: Design, catalog: Catalog, rates: Rates): Estimate {
  const drafts = new Map<string, Draft>()
  const put = (line: Draft) => {
    const same = drafts.get(line.key)
    if (same) {
      same.qty += line.qty
      same.itemIds.push(...line.itemIds)
    } else drafts.set(line.key, line)
  }
  const putFinish = (material: Material, area: number, itemIds: string[]) =>
    put({
      key: `finish:${material.id}`, group: 'finishing', name: material.name, note: material.waste ? `Includes ${Math.round(material.waste * 100)}% waste` : '',
      qty: area * (1 + material.waste), unit: 'm²', material: material.pricePerM2, labor: material.laborPerM2, supplier: material.supplier, leadDays: material.leadDays, itemIds,
    })
  let areaM2 = 0

  for (const floor of design.floors) {
    for (const wall of floor.walls) {
      if (wall.kind !== 'new') continue
      const openings = openArea(floor.openings.filter((o) => o.wallId === wall.id), floor.height)
      put({
        key: `wall:${wall.thickness}`, group: 'structure', name: 'New partition wall', note: `${wall.thickness} mm thick`,
        qty: Math.max(0, wallLength(wall) * floor.height - openings) / 1e6, unit: 'm²', ...NEW_WALL, supplier: 'Site team', leadDays: 3, itemIds: [],
      })
    }
    for (const opening of floor.openings) {
      if (opening.kind !== 'new') continue
      put({
        key: `opening:${opening.type}:${opening.width}x${opening.height}`, group: 'structure', name: `New ${OPENING_LABEL[opening.type].toLowerCase()}`,
        note: `${opening.width} × ${opening.height} mm`, qty: 1, unit: 'unit', ...NEW_OPENING[opening.type], supplier: 'Joinery workshop', leadDays: 14, itemIds: [],
      })
    }

    const analysis = analyzeFloor(floor)
    for (const room of analysis.rooms) {
      const quantities = roomQuantities(room, analysis, floor)
      areaM2 += room.areaM2
      for (const [id, area] of [
        [room.settings.floorId, quantities.floorM2],
        [room.settings.wallId, quantities.wallM2],
        [room.settings.ceilingId, quantities.ceilingM2],
      ] as const) {
        const material = catalog.materials.find((m) => m.id === id)
        if (!material) continue
        putFinish(material, area, [])
      }
    }

    const blocks = blocksOf(floor).filter((b) => b.height > 0)
    for (const block of blocks) {
      const { surfaceM2, volumeM3 } = blockQuantities(block, blocks)
      const material = catalog.materials.find((m) => m.id === block.materialId)
      if (material?.pricePerM2) putFinish(material, surfaceM2, [block.id])
      if (!block.rate) continue
      const { per, price } = block.rate
      put({
        key: `block:${block.name}:${per}:${price}`, group: 'structure', name: block.name, note: 'Modeled in 3D', qty: { unit: 1, m2: surfaceM2, m3: volumeM3 }[per], unit: BLOCK_UNIT[per],
        material: price, labor: 0, supplier: 'Site team', leadDays: 7, itemIds: [block.id],
      })
    }

    for (const line of mepQuantities(floor)) put({ ...line, group: 'mep', supplier: 'MEP contractor', leadDays: 7, itemIds: [] })

    for (const item of floor.items) {
      const finish = finishFor(item, catalog)
      const cost = itemCost(item, catalog)
      if (item.cabinet) {
        const s = item.cabinet
        put({
          key: `cabinet:${item.id}`, group: 'custom', name: item.name || CABINET_LABEL[s.type], note: `${s.width} × ${s.depth} × ${s.height} mm, ${BOARD[s.board].label}, ${finish?.name ?? 'no finish'}`,
          qty: 1, unit: 'unit', ...cost, supplier: 'Workshop', leadDays: 21, itemIds: [item.id],
        })
        continue
      }
      const asset = catalog.assets.find((a) => a.id === item.assetId)
      put({
        key: `item:${item.assetId}:${finish?.id ?? ''}`, group: 'furniture', name: asset?.name ?? `${item.name} (not in the catalog)`, note: [asset?.sku, finish?.name].filter(Boolean).join(', '),
        qty: 1, unit: 'unit', ...cost, supplier: asset?.supplier ?? 'None yet', leadDays: asset?.leadDays ?? 0, itemIds: [item.id],
      })
    }
  }

  const factor = sellingFactor(rates)
  const lines = [...drafts.values()]
    .map((draft): CostLine => {
      const qty = round2(draft.qty)
      const cost = Math.round(qty * (draft.material + draft.labor))
      // Rounded per line, so the column a client adds up equals the total they pay.
      return { ...draft, qty, cost, price: Math.round((cost * factor) / 1000) * 1000 }
    })
    .filter((line) => line.qty > 0)
    .sort((a, b) => COST_GROUPS.indexOf(a.group) - COST_GROUPS.indexOf(b.group) || b.cost - a.cost)

  const direct = lines.reduce((sum, l) => sum + l.cost, 0)
  const labor = lines.reduce((sum, l) => sum + Math.round(l.qty * l.labor), 0)
  const subtotal = lines.reduce((sum, l) => sum + l.price, 0)
  const overhead = Math.round(direct * rates.overhead)
  const tax = Math.round(subtotal * rates.tax)
  return { lines, material: direct - labor, labor, direct, overhead, margin: subtotal - direct - overhead, subtotal, tax, total: subtotal + tax, areaM2 }
}

export interface LineChange {
  key: string
  name: string
  unit: string
  before: number
  after: number
  priceDelta: number
}

export interface Impact {
  changes: LineChange[]
  totalDelta: number
  costDelta: number
  marginDelta: number
}

/** What one design change does to the budget, line by line, biggest first. */
export function compareEstimates(before: Estimate, after: Estimate): Impact {
  const old = new Map(before.lines.map((l) => [l.key, l]))
  const changes: LineChange[] = []
  for (const line of after.lines) {
    const was = old.get(line.key)
    old.delete(line.key)
    if (was?.qty === line.qty && was.price === line.price) continue
    changes.push({ key: line.key, name: line.name, unit: line.unit, before: was?.qty ?? 0, after: line.qty, priceDelta: line.price - (was?.price ?? 0) })
  }
  for (const line of old.values()) changes.push({ key: line.key, name: line.name, unit: line.unit, before: line.qty, after: 0, priceDelta: -line.price })
  changes.sort((a, b) => Math.abs(b.priceDelta) - Math.abs(a.priceDelta))
  return { changes, totalDelta: after.total - before.total, costDelta: after.direct - before.direct, marginDelta: after.margin - before.margin }
}

export interface Production {
  cabinets: { item: PlacedItem; build: CabinetBuild }[]
  stocks: { label: string; sheets: SheetLayout[]; oversize: string[] }[]
  hours: number
}

/** Every custom cabinet in the design with shared cutting layouts per board type. */
export function planProduction(design: Design, catalog: Catalog): Production {
  const cabinets = design.floors.flatMap((f) => f.items).flatMap((item) => (item.cabinet ? [{ item, build: buildCabinet(item.cabinet, finishFor(item, catalog), catalog.workshop) }] : []))
  const stocks = new Map<string, { name: string; qty: number; length: number; width: number }[]>()
  for (const { item, build } of cabinets) {
    for (const part of build.parts) {
      const label = part.stock === 'back' ? 'Plywood 6 mm' : BOARD[item.cabinet!.board].label
      stocks.set(label, [...(stocks.get(label) ?? []), part])
    }
  }
  return {
    cabinets,
    stocks: [...stocks].map(([label, parts]) => ({ label, ...nestParts(parts) })),
    hours: cabinets.reduce((sum, c) => sum + c.build.hours, 0),
  }
}
