import { describe, expect, it } from 'vitest'
import { arrayParts, blockQuantities, blocksOf, blockSize, circle, groupBlocks, isOutline, mirrorBlocks, moveParts, newBlock, offsetFace, parseEntry, pushFace, rectangle, resizeBlocks, sideAt, snapPoints, turnParts, withGroups, type Block } from './blocks'
import { buildModel } from './bim'
import { calibrate, duplicateFloor, emptyFloor, type Floor } from './design'
import { estimate } from './estimate'
import type { Catalog } from './catalog'
import { diffDesigns } from './designDiff'
import { writeDxf } from './dxfWrite'

const box = (w: number, d: number, h: number, bottom = 0): Block => ({ ...newBlock(rectangle({ x: 0, y: 0 }, { x: w, y: d }), bottom), height: h })
const on = (...blocks: Block[]): Floor => ({ ...emptyFloor('Floor 1'), blocks })
const catalog = { assets: [], cabinets: [], materials: [{ id: 'oak', kind: 'finish', name: 'Oak', sku: '', supplier: 'S', color: '#aa8855', texture: 'wood', tile: null, pricePerM2: 100_000, laborPerM2: 50_000, waste: 0.1, leadDays: 3, upcharge: 0 }], workshop: {} } as unknown as Catalog
const rates = { overhead: 0, margin: 0, vat: 0, contingency: 0 } as never

describe('push and pull', () => {
  it('raises a flat face and pulls a side out', () => {
    const b = newBlock(rectangle({ x: 0, y: 0 }, { x: 1000, y: 500 }), 0)
    const raised = pushFace(on(b), b.id, { kind: 'top' }, 720)
    const side = sideAt(b, { x: 1000, y: 250 })
    expect(blockSize(blocksOf(pushFace(raised, b.id, side, 200)))).toMatchObject({ w: 1200, d: 500, h: 720 })
    expect(blockSize(blocksOf(pushFace(raised, b.id, side, -200)))).toMatchObject({ w: 800 })
  })
  it('works the same for an outline drawn the other way round', () => {
    const b = { ...box(1000, 500, 100), outline: rectangle({ x: 0, y: 0 }, { x: 1000, y: 500 }).toReversed() }
    expect(blockSize(blocksOf(pushFace(on(b), b.id, sideAt(b, { x: 0, y: 250 }), 100)))).toMatchObject({ x: -100, w: 1100 })
  })
  it('refuses to turn a shape inside out or sink it', () => {
    const b = box(1000, 500, 100)
    expect(() => pushFace(on(b), b.id, sideAt(b, { x: 1000, y: 250 }), -1000)).toThrow()
    expect(() => pushFace(on(b), b.id, sideAt(b, { x: 1000, y: 250 }), -1500)).toThrow()
    expect(() => pushFace(on(b), b.id, { kind: 'top' }, -100)).toThrow()
    expect(() => pushFace(on(b), b.id, { kind: 'bottom' }, 50)).toThrow()
  })
  it('changes the radius of a cylinder', () => {
    const b = { ...newBlock(circle({ x: 0, y: 0 }, 300), 0, true), height: 100 }
    expect(blockSize(blocksOf(pushFace(on(b), b.id, sideAt(b, { x: 300, y: 0 }), 100))).w).toBeCloseTo(800, -1)
  })
  it('cuts a hole through, or a recess when it stops halfway', () => {
    const table = box(1000, 1000, 100)
    const face = newBlock(rectangle({ x: 300, y: 300 }, { x: 700, y: 700 }), 100)
    const through = blocksOf(pushFace(on(table, face), face.id, { kind: 'top' }, -100))
    expect(through).toHaveLength(1)
    expect(through[0]!.holes).toHaveLength(1)
    const recess = blocksOf(pushFace(on(table, face), face.id, { kind: 'top' }, -40))
    expect(recess.map((b) => [b.bottom, b.height, b.holes.length])).toEqual([[0, 60, 0], [60, 40, 1]])
    expect(new Set(recess.map((b) => b.group)).size).toBe(1)
    // Same surface as the solid table plus the four recess walls.
    expect(recess.reduce((sum, b) => sum + blockQuantities(b, recess).surfaceM2, 0)).toBeCloseTo(1 + 0.4 + 4 * 0.4 * 0.04 + 0, 1)
  })
  it('does not cut across the edge or through another hole', () => {
    const table = box(1000, 1000, 100)
    const face = newBlock(rectangle({ x: 0, y: 300 }, { x: 700, y: 700 }), 100)
    expect(() => pushFace(on(table, face), face.id, { kind: 'top' }, -50)).toThrow()
  })
})

describe('editing', () => {
  it('offsets a face inwards and rejects one that does not fit', () => {
    expect(blockSize([offsetFace(box(1000, 500, 100), 50)])).toMatchObject({ x: 50, w: 900, d: 400, bottom: 100 })
    expect(() => offsetFace(box(1000, 500, 100), 250)).toThrow()
    expect(() => offsetFace(box(1000, 500, 100), 300)).toThrow()
  })
  it('moves, copies and spreads parts', () => {
    const b = box(100, 100, 100)
    expect(blockSize(blocksOf(moveParts(on(b), [b.id], { x: 10, y: 20, z: -500 }).floor))).toMatchObject({ x: 10, y: 20, bottom: 0 })
    const by = { x: 1200, y: 0, z: 0 }
    const copied = moveParts(on(b), [b.id], by, true)
    expect(copied.ids[0]).not.toBe(b.id)
    const xs = (f: Floor) => blocksOf(f).map((p) => Math.round(blockSize([p]).x)).toSorted((p, q) => p - q)
    expect(xs(arrayParts(copied.floor, [b.id], by, 4, false))).toEqual([0, 1200, 2400, 3600, 4800])
    expect(xs(arrayParts(copied.floor, [b.id], by, 4, true))).toEqual([0, 300, 600, 900, 1200])
  })
  it('keeps groups together and gives copies a group of their own', () => {
    const [a, b] = [box(100, 100, 100), box(100, 100, 100, 100)]
    const floor = groupBlocks(on(a, b), [a.id, b.id])
    expect(withGroups(floor, [a.id])).toHaveLength(2)
    const copy = moveParts(floor, [a.id, b.id], { x: 500, y: 0, z: 0 }, true)
    expect(new Set(blocksOf(copy.floor).map((x) => x.group)).size).toBe(2)
  })
  it('turns, resizes and mirrors', () => {
    const b = box(1000, 500, 100)
    const turned = blockSize(blocksOf(turnParts(on(b), [b.id], { x: 500, y: 250 }, 90).floor))
    expect([turned.w, turned.d].map(Math.round)).toEqual([500, 1000])
    expect(blockSize(blocksOf(resizeBlocks(on(b), [b.id], { w: 2000, h: 50 })))).toMatchObject({ x: 0, w: 2000, d: 500, h: 50 })
    expect(blockSize(blocksOf(mirrorBlocks(on(b), [b.id])))).toMatchObject({ x: 0, w: 1000 })
  })
  it('knows a crossing outline from a clean one', () => {
    expect(isOutline(rectangle({ x: 0, y: 0 }, { x: 100, y: 100 }))).toBe(true)
    expect(isOutline([{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 100, y: 0 }, { x: 0, y: 100 }])).toBe(false)
  })
  it('offers corners, middles and centers to snap to', () => {
    const kinds = (b: Block) => new Set(snapPoints(on(b), { blocks: true, walls: false }).map((s) => s.kind))
    expect(kinds(box(100, 100, 100))).toEqual(new Set(['Endpoint', 'Midpoint']))
    expect(kinds({ ...newBlock(circle({ x: 0, y: 0 }, 100), 0, true), height: 10 })).toContain('Center')
  })
})

describe('typed sizes', () => {
  it.each([
    ['3000', false, { kind: 'length', value: 3000 }],
    ['3,000 mm', false, { kind: 'length', value: 3000 }],
    ['2,5 m', false, { kind: 'length', value: 2500 }],
    ['40cm', false, { kind: 'length', value: 400 }],
    ['3000x2000', true, { kind: 'size', a: 3000, b: 2000 }],
    ['3,000 x 2,000', true, { kind: 'size', a: 3000, b: 2000 }],
    ['3000, 2000', true, { kind: 'size', a: 3000, b: 2000 }],
    ['x4', false, { kind: 'array', count: 4, divide: false }],
    ['/3', false, { kind: 'array', count: 3, divide: true }],
    ['x1', false, null],
    ['', false, null],
    ['3000', true, null],
    ['abc', false, null],
  ] as const)('reads %s', (text, pair, entry) => expect(parseEntry(text, pair)).toEqual(entry))
})

describe('the rest of the app', () => {
  it('prices the finish and the body', () => {
    const b = { ...box(1000, 1000, 1000), materialId: 'oak', rate: { per: 'm3' as const, price: 2_000_000 } }
    const { lines } = estimate({ floors: [on(b)] }, catalog, rates)
    expect(lines.find((l) => l.key === 'finish:oak')!.qty).toBeCloseTo(5.5)
    expect(lines.find((l) => l.key.startsWith('block:'))).toMatchObject({ qty: 1, unit: 'm³' })
  })
  it('puts shapes with a height in the BIM model and all of them in the DXF', () => {
    const floor = on(box(1000, 500, 720), newBlock(rectangle({ x: 0, y: 0 }, { x: 10, y: 10 }), 0))
    expect(buildModel({ floors: [floor] }, catalog).elements.filter((e) => e.category === 'shape')).toMatchObject([{ size: '1000 × 500 × 720', volume: 0.36 }])
    expect(writeDxf(floor).match(/LINE\r\n8\r\nA-MODEL/g)).toHaveLength(8)
  })
  it('lists shape changes in the changelog', () => {
    const [b, floor] = [box(1000, 500, 720), on()]
    const before = { floors: [{ ...floor, blocks: [b] }] }
    const after = { floors: [pushFace(before.floors[0]!, b.id, { kind: 'top' }, 100)] }
    expect(diffDesigns(before, after)).toHaveLength(1)
  })
  it('scales with the plan and stays behind when a floor is duplicated', () => {
    const plan = { imageId: 'p', x: 0, y: 0, width: 100, height: 100, mmPerPx: 10, opacity: 1, calibrated: true, visible: true }
    const floor: Floor = { ...on(box(1000, 500, 720)), plan }
    expect(blockSize(blocksOf(calibrate(floor, 20)))).toMatchObject({ w: 2000, d: 1000, h: 720 })
    expect(blocksOf(duplicateFloor(floor, 'Floor 2'))).toEqual([])
  })
})
