import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { seedProjects } from '@/infrastructure/local/projectSeed'
import { detailOf, type Target, type Viewer } from './detail'
import { estimate } from './estimate'
import { rupiah } from '@/lib/format'

const catalog = seedCatalog()
const project = seedProjects(catalog, '2026-01-10T03:00:00.000Z').find((p) => p.id === 'prj-apartemen')!
const floor = project.design.floors[0]!
const budget = estimate(project.design, catalog, project.rates)
const ask = (target: Target, viewer: Viewer = 'client') => detailOf(target, floor, catalog, budget, viewer)

describe('detailOf', () => {
  it('prices an item as the estimate does and keeps cost for the owner', () => {
    const item = floor.items.find((i) => i.assetId)!
    const line = budget.lines.find((l) => l.itemIds.includes(item.id))!
    const labels = (viewer: Viewer) => ask({ type: 'item', id: item.id }, viewer)!.rows.map(([k]) => k)
    expect(ask({ type: 'item', id: item.id })!.price!.value).toBe(rupiah(line.price / line.qty))
    expect(labels('client')).not.toContain('Supplier')
    expect(labels('team')).toContain('Supplier')
    expect(labels('team')).not.toContain('Cost per unit')
    expect(labels('owner')).toContain('Cost per unit')
  })

  it('names the paint on the side of the wall that was hit', () => {
    const wall = floor.walls[0]!
    const room = floor.rooms.find((r) => r.wallId)!
    expect(ask({ type: 'wall', id: wall.id, roomId: room.id })!.title).toBe(catalog.materials.find((m) => m.id === room.wallId)!.name)
    expect(ask({ type: 'wall', id: wall.id, roomId: null })).toMatchObject({ title: 'Outer side', price: null })
  })

  it('answers for floors, openings and custom cabinets, and gives nothing for a deleted target', () => {
    const room = floor.rooms.find((r) => r.floorId)!
    expect(ask({ type: 'floor', id: room.id })).toMatchObject({ kind: 'Floor', price: { label: `Price for ${room.name}` } })
    expect(ask({ type: 'opening', id: floor.openings[0]!.id })!.rows[0]![0]).toBe('Size')
    expect(ask({ type: 'item', id: floor.items.find((i) => i.cabinet)!.id })!.rows.map(([k]) => k)).toContain('Board')
    for (const type of ['item', 'opening', 'floor', 'ceiling'] as const) expect(ask({ type, id: 'gone' })).toBeNull()
  })
})
