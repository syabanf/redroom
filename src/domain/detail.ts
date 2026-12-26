import { meters, percent, rupiah, squareMeters, plural } from '@/lib/format'
import { blockQuantities, blocksOf, blockSize } from './blocks'
import { BOARD, CABINET_LABEL } from './cabinet'
import { CATEGORY_LABEL, type Catalog } from './catalog'
import { OPENING_LABEL, wallLength, type Floor } from './design'
import { finishFor, type CostLine, type Estimate } from './estimate'
import { analyzeFloor, roomQuantities } from './rooms'

/** Something a person can point at while walking through the design. */
export type Target =
  | { type: 'item' | 'block' | 'opening' | 'floor' | 'ceiling'; id: string }
  /** `roomId` is the room whose side of the wall was hit, or null outside. */
  | { type: 'wall'; id: string; roomId: string | null }

/** `client` sees selling prices, `team` also suppliers, `owner` also cost. */
export type Viewer = 'client' | 'team' | 'owner'

export interface Detail {
  kind: string
  title: string
  color: string | null
  rows: (readonly [label: string, value: string])[]
  /** Null when the thing adds nothing to the budget. */
  price: { label: string; value: string } | null
}

const mm = (...sizes: number[]) => `${sizes.map(Math.round).join(' × ')} mm`

/** Answers what the target is made of and what it costs. Prices come from the estimate, so they match it. */
export function detailOf(target: Target, floor: Floor, catalog: Catalog, budget: Estimate, viewer: Viewer): Detail | null {
  const unitPrice = (line: CostLine) => rupiah(line.price / line.qty)
  const source = (line: CostLine | undefined): Detail['rows'] => {
    if (!line || viewer === 'client') return []
    const rows: Detail['rows'] = [['Supplier', line.supplier], ['Delivery time', plural(line.leadDays, 'day')]]
    return viewer === 'owner' ? [...rows, [`Cost per ${line.unit}`, rupiah(line.material + line.labor)]] : rows
  }

  if (target.type === 'item') {
    const item = floor.items.find((i) => i.id === target.id)
    if (!item) return null
    const line = budget.lines.find((l) => l.itemIds.includes(item.id))
    const asset = catalog.assets.find((a) => a.id === item.assetId)
    const finish = finishFor(item, catalog)
    const rows: Detail['rows'] = [['Size', mm(item.w, item.d, item.h)]]
    if (item.cabinet) rows.push(['Board', BOARD[item.cabinet.board].label])
    if (finish) rows.push(['Finish', finish.name])
    if (asset?.sku) rows.push(['Code', asset.sku])
    return {
      kind: item.cabinet ? CABINET_LABEL[item.cabinet.type] : asset ? CATEGORY_LABEL[asset.category] : 'Item',
      title: item.name || (asset?.name ?? 'Custom furniture'),
      color: finish?.color ?? asset?.color ?? null,
      rows: [...rows, ...source(line)],
      price: line ? { label: 'Price per unit', value: unitPrice(line) } : null,
    }
  }

  if (target.type === 'block') {
    const blocks = blocksOf(floor)
    const block = blocks.find((b) => b.id === target.id)
    if (!block) return null
    const { w, d, h } = blockSize([block])
    const { surfaceM2, volumeM3 } = blockQuantities(block, blocks)
    const finish = catalog.materials.find((m) => m.id === block.materialId)
    const line = budget.lines.find((l) => l.itemIds.includes(block.id) && l.key.startsWith('finish:'))
    const body = budget.lines.find((l) => l.itemIds.includes(block.id) && l.key.startsWith('block:'))
    const price = (line && finish ? (line.price / line.qty) * surfaceM2 * (1 + finish.waste) : 0) + (body && block.rate ? (body.price / body.qty) * { unit: 1, m2: surfaceM2, m3: volumeM3 }[block.rate.per] : 0)
    return {
      kind: 'Modeled shape', title: block.name, color: finish?.color ?? block.color,
      rows: [['Size', mm(w, d, h)], ['Surface', squareMeters(surfaceM2)], ['Finish', finish?.name ?? 'No material yet'], ...source(line)],
      price: price ? { label: 'Price per unit', value: rupiah(price) } : null,
    }
  }

  if (target.type === 'opening') {
    const opening = floor.openings.find((o) => o.id === target.id)
    if (!opening) return null
    const line = opening.kind === 'new' ? budget.lines.find((l) => l.key === `opening:${opening.type}:${opening.width}x${opening.height}`) : undefined
    return {
      kind: OPENING_LABEL[opening.type],
      title: `${opening.kind === 'new' ? 'New' : 'Existing'} ${OPENING_LABEL[opening.type].toLowerCase()}`,
      color: null,
      rows: [['Size', mm(opening.width, opening.height)], ...(opening.sill ? [['Height above floor', meters(opening.sill)] as const] : []), ...source(line)],
      price: line ? { label: 'Price per unit', value: unitPrice(line) } : null,
    }
  }

  const analysis = analyzeFloor(floor)
  const roomId = target.type === 'wall' ? target.roomId : target.id
  const room = analysis.rooms.find((r) => r.settings.id === roomId)
  const surface = room && {
    wall: { kind: 'Wall', id: room.settings.wallId, area: 'wallM2' },
    floor: { kind: 'Floor', id: room.settings.floorId, area: 'floorM2' },
    ceiling: { kind: 'Ceiling', id: room.settings.ceilingId, area: 'ceilingM2' },
  }[target.type]
  const material = catalog.materials.find((m) => m.id === surface?.id)
  const line = material && budget.lines.find((l) => l.key === `finish:${material.id}`)
  const rows: Detail['rows'] = []

  if (target.type === 'wall') {
    const wall = floor.walls.find((w) => w.id === target.id)
    if (!wall) return null
    rows.push(['Length × height', `${meters(wallLength(wall))} × ${meters(floor.height)}`], ['Thickness', mm(wall.thickness)])
    const build = wall.kind === 'new' ? budget.lines.find((l) => l.key === `wall:${wall.thickness}`) : undefined
    rows.push(['Construction', build ? `New, ${unitPrice(build)} per m²` : 'Existing'])
  }
  if (!room || !surface) return rows.length ? { kind: 'Wall', title: 'Outer side', color: null, rows, price: null } : null

  const area = roomQuantities(room, analysis, floor)[surface.area as 'wallM2' | 'floorM2' | 'ceilingM2']
  rows.push(['Room', room.settings.name], ['Area in this room', squareMeters(area)])
  if (line) rows.push(['Price per m²', unitPrice(line)])
  if (material?.waste) rows.push(['Cutting allowance', percent(material.waste)])
  return {
    kind: surface.kind,
    title: material?.name ?? 'No material yet',
    color: material?.color ?? null,
    rows: [...rows, ...source(line)],
    price: line && material ? { label: `Price for ${room.settings.name}`, value: rupiah((line.price / line.qty) * area * (1 + material.waste)) } : null,
  }
}
