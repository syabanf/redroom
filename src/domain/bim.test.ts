import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { buildModel, levelsOf, scheduleOf, SLAB } from './bim'
import { findClashes } from './clash'
import type { Design, Floor, PlacedItem, Wall } from './design'
import { ifcGuid, writeIfc } from './ifcWrite'
import { planeOf, sectionOf } from './section'

const catalog = seedCatalog()
const wall = (id: string, ax: number, ay: number, bx: number, by: number): Wall => ({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness: 150, kind: 'new' })
const box = (id: string, x: number, y: number): PlacedItem => ({ id, assetId: null, cabinet: null, name: id, x, y, elevation: 0, rotation: 0, w: 1000, d: 1000, h: 800, finishId: null })
/** A 6 × 4 m room with a door in the south wall and a window in the north wall. */
const room = (patch: Partial<Floor> = {}): Floor => ({
  id: 'f1', name: 'Floor 1', height: 3000, plan: null, rooms: [], items: [],
  walls: [wall('n', 0, 0, 6000, 0), wall('e', 6000, 0, 6000, 4000), wall('s', 6000, 4000, 0, 4000), wall('w', 0, 4000, 0, 0)],
  openings: [{ id: 'door', wallId: 's', type: 'door', at: 3000, width: 900, height: 2100, sill: 0, kind: 'new' }, { id: 'win', wallId: 'n', type: 'window', at: 3000, width: 1200, height: 1200, sill: 900, kind: 'new' }],
  ...patch,
})
const design = (...floors: Floor[]): Design => ({ floors })
const pipe = (id: string, system: 'cold' | 'waste', height: number, ...points: [number, number][]) => ({ id, system, points: points.map(([x, y]) => ({ x, y })), height, size: null, circuit: 0 })

describe('building model', () => {
  const model = buildModel(design(room()), catalog)

  it('stacks levels with a slab between them', () => {
    expect(levelsOf([room(), room({ id: 'f2' })]).map((l) => l.elevation)).toEqual([0, 3000 + SLAB])
  })

  it('names grid lines after the walls', () => {
    expect(model.grids).toEqual({ x: [{ tag: 'A', at: 0 }, { tag: 'B', at: 6000 }], y: [{ tag: '1', at: 0 }, { tag: '2', at: 4000 }] })
  })

  it('counts wall area without the openings', () => {
    const south = model.elements.find((e) => e.id === 's')!
    expect(south.area).toBeCloseTo(6 * 3 - 0.9 * 2.1)
    expect(south.external).toBe(true)
  })

  it('gives equal parts one mark and counts them in a schedule', () => {
    const twin = room({ openings: [...room().openings, { ...room().openings[0]!, id: 'door2', at: 1000 }] })
    expect(scheduleOf(buildModel(design(twin), catalog), 'door')).toMatchObject([{ mark: 'D1', size: '900 × 2100', count: 2, ids: ['door', 'door2'] }])
  })
})

describe('section', () => {
  const model = buildModel(design(room()), catalog)
  it('cuts the side walls and looks at the window behind', () => {
    const parts = sectionOf(model.elements, planeOf('a', model, { a: 2000, b: 3000 }))
    const cut = parts.filter((p) => p.cut.length && p.element.category === 'wall').map((p) => p.element.id)
    expect(cut.toSorted()).toEqual(['e', 'w'])
    expect(parts.find((p) => p.element.id === 'win')!.beyond).toEqual([{ from: 2400, to: 3600, bottom: 900, top: 2100 }])
    expect(parts.some((p) => p.element.id === 'door')).toBe(false)
  })

  it('leaves a gap where the plane passes through a door', () => {
    const parts = sectionOf(model.elements, planeOf('b', model, { a: 2000, b: 3000 }))
    const south = parts.find((p) => p.element.id === 's')!
    expect(south.cut).toHaveLength(1)
    expect(south.cut[0]).toMatchObject({ bottom: 2100, top: 3000 })
  })

  it('sees the whole front without cutting it', () => {
    const parts = sectionOf(model.elements, planeOf('front', model, { a: 0, b: 0 }))
    expect(parts.every((p) => p.cut.length === 0)).toBe(true)
    expect(parts.at(-1)!.element.id).toBe('s')
  })
})

describe('clashes', () => {
  const check = (patch: Partial<Floor>) => findClashes(buildModel(design(room(patch)), catalog)).map((c) => `${c.kind} ${c.a.sourceId} ${c.b.sourceId}`)

  it('finds nothing in a clear room', () => {
    expect(check({ items: [box('meja', 1500, 1500), box('lemari', 4500, 1500)] })).toEqual([])
  })

  it('finds furniture that overlaps, sticks into a wall or blocks a door', () => {
    expect(check({ items: [box('a', 1500, 1500), box('b', 2300, 1500)] })).toEqual(['clash a b'])
    expect(check({ items: [box('a', 400, 1500)] })).toEqual(['clash a w'])
    // The leaf swings out of the room, because the south wall runs from right to left.
    expect(check({ items: [box('a', 3000, 4600)] })).toEqual(['clearance a door'])
  })

  it('finds pipes that cross at the same height and lets them pass above each other', () => {
    const cross = (height: number) => ({ mep: { points: [], runs: [pipe('dingin', 'cold', 300, [1000, 2000], [3000, 2000]), pipe('kotor', 'waste', height, [2000, 1000], [2000, 3000])] } })
    expect(check(cross(300))).toEqual(['clash dingin kotor'])
    expect(check(cross(500))).toEqual([])
  })

  it('asks for a sleeve where a pipe goes through a wall', () => {
    expect(check({ mep: { points: [], runs: [pipe('dingin', 'cold', 300, [1000, 2000], [1000, 5000])] } })).toEqual(['sleeve dingin s'])
  })
})

describe('ifc', () => {
  const file = writeIfc(buildModel(design(room()), catalog), { id: 'p', name: "Rumah Ny. D'Costa – uji", location: '' }, '2026-12-24T00:00:00.000Z', () => '#cccccc')
  it('keeps ids stable and valid', () => {
    expect(ifcGuid('a')).toBe(ifcGuid('a'))
    expect(ifcGuid('a')).not.toBe(ifcGuid('b'))
    expect(ifcGuid('a')).toMatch(/^[0-3][0-9A-Za-z_$]{21}$/)
  })

  it('writes each part, with holes for the openings', () => {
    const count = (type: string) => file.split('\n').filter((l) => l.includes(`=${type}(`)).length
    expect([count('IFCWALL'), count('IFCDOOR'), count('IFCWINDOW'), count('IFCOPENINGELEMENT'), count('IFCSPACE'), count('IFCGRID')]).toEqual([4, 1, 1, 2, 1, 1])
    expect(file).toContain("D''Costa \\X2\\2013\\X0\\ uji")
  })

  it('points only at lines that exist', () => {
    const ids = new Set(file.match(/^#\d+/gm))
    expect(file.match(/#\d+/g)!.every((ref) => ids.has(ref))).toBe(true)
  })
})
