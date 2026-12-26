import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { apartmentFloor, seedProjects, seedSettings } from '@/infrastructure/local/projectSeed'
import { buildCabinet, CABINET_DEFAULT, cabinetProblem, nestParts, SHEET, type CabinetType } from './cabinet'
import { calibrate, emptyFloor, moveCorner, slideWall, wallLength, withWalls, type Floor, type Wall } from './design'
import { detectWalls } from './detect'
import { parseDxf } from './dxf'
import { compareEstimates, estimate } from './estimate'
import { addRevision, decideRevision, sendRevision, stageOf } from './project'
import { analyzeFloor, canStand, cornerReach, roomQuantities, syncRooms, wallPieces } from './rooms'
import { snapItem, snapWallPoint, wallThrough } from './snap'

const wall = (id: string, ax: number, ay: number, bx: number, by: number, thickness = 100): Wall => ({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness, kind: 'existing' })
const box = (): Floor => ({ ...emptyFloor('Uji'), height: 3000, walls: [wall('t', 0, 0, 4100, 0), wall('r', 4100, 0, 4100, 3100), wall('b', 4100, 3100, 0, 3100), wall('l', 0, 3100, 0, 0)] })
const catalog = seedCatalog()
const NOW = '2026-01-10T03:00:00.000Z'

describe('rooms', () => {
  it('measures a room between its finished wall faces', () => {
    const [room, ...others] = analyzeFloor(box()).rooms
    expect(others).toHaveLength(0)
    expect(room!.areaM2).toBeCloseTo(12, 6)
    expect(room!.perimeterMm).toBeCloseTo(14_000, 6)
  })

  it('splits at a T junction and keeps both sides of the shared wall apart', () => {
    const floor = { ...box(), walls: [...box().walls, wall('m', 2050, 0, 2050, 3100)] }
    const analysis = analyzeFloor(floor)
    expect(analysis.rooms.map((r) => r.areaM2)).toEqual([expect.closeTo(5.85, 6), expect.closeTo(5.85, 6)])
    const middle = analysis.spans.find((s) => s.wall.id === 'm')!
    expect(middle.front).not.toBe(middle.back)
    expect(analysis.spans.filter((s) => s.wall.id === 't')).toHaveLength(2)
  })

  it('subtracts openings from the wall area and adds both faces of a dead end', () => {
    const floor: Floor = { ...box(), openings: [{ id: 'o', wallId: 't', type: 'door', at: 2000, width: 1000, height: 2000, sill: 0, kind: 'existing' }] }
    const analysis = analyzeFloor(floor)
    expect(roomQuantities(analysis.rooms[0]!, analysis, floor).wallM2).toBeCloseTo(14 * 3 - 2, 6)
    const spur = { ...floor, walls: [...floor.walls, wall('s', 2050, 3100, 2050, 2100)] }
    const again = analyzeFloor(spur)
    expect(again.rooms).toHaveLength(1)
    expect(roomQuantities(again.rooms[0]!, again, spur).wallM2).toBeCloseTo(14 * 3 - 2 + 6, 6)
  })

  it('takes a free-standing column out of the floor area', () => {
    const column = [wall('c1', 1500, 1500, 2500, 1500), wall('c2', 2500, 1500, 2500, 2000), wall('c3', 2500, 2000, 1500, 2000), wall('c4', 1500, 2000, 1500, 1500)]
    const rooms = analyzeFloor({ ...box(), walls: [...box().walls, ...column] }).rooms
    expect(rooms.find((r) => r.holes.length)!.areaM2).toBeCloseTo(12 - 1.1 * 0.6, 6)
  })

  it('keeps the finishes of a room when its wall moves', () => {
    const named = syncRooms(box())
    named.rooms[0]!.floorId = 'flo-oak'
    const moved = syncRooms(moveCorner(moveCorner(named, { x: 4100, y: 0 }, { x: 6100, y: 0 }), { x: 4100, y: 3100 }, { x: 6100, y: 3100 }))
    expect(moved.rooms).toHaveLength(1)
    expect(analyzeFloor(moved).rooms[0]).toMatchObject({ settings: { floorId: 'flo-oak' }, areaM2: expect.closeTo(18, 6) })
  })

  it('lets people through doors and nowhere else', () => {
    const floor: Floor = { ...box(), openings: [{ id: 'o', wallId: 't', type: 'door', at: 2000, width: 900, height: 2100, sill: 0, kind: 'existing' }] }
    expect(canStand(floor, { x: 2000, y: 0 })).toBe(true)
    expect(canStand(floor, { x: 3500, y: 0 })).toBe(false)
  })
})

describe('snapping', () => {
  const item = { ...apartmentFloor(catalog).items.find((i) => i.assetId === 'shelf-1')!, w: 1000, d: 300 }

  it.each([[2000, 300, 0], [300, 1500, 270], [2000, 2800, 180], [3800, 1500, 90]])('puts the back of a shelf at %i,%i flush to its wall', (x, y, rotation) => {
    const placed = snapItem(box(), item, { x, y }, true)
    expect(placed.rotation).toBe(rotation)
    expect(wallThrough(box(), placed)).toBeUndefined()
    expect(wallThrough(box(), { ...placed, d: 400 })).toBeDefined()
  })

  it('slides flush into the corner', () => {
    expect(snapItem(box(), item, { x: 700, y: 250 }, true)).toMatchObject({ x: 550, y: 200, rotation: 0 })
  })

  it('snaps wall ends to corners, then keeps them level', () => {
    expect(snapWallPoint(box(), { x: 60, y: 40 }, 150, null)).toEqual({ point: { x: 0, y: 0 }, joined: true })
    expect(snapWallPoint(emptyFloor('x'), { x: 2030, y: 90 }, 150, { x: 0, y: 0 }).point).toEqual({ x: 2050, y: 0 })
  })
})

describe('wall solids', () => {
  it('leaves a hole for a window and fills the corners', () => {
    const floor: Floor = { ...box(), openings: [{ id: 'o', wallId: 't', type: 'window', at: 2000, width: 1000, height: 1200, sill: 900, kind: 'existing' }] }
    const span = analyzeFloor(floor).spans.find((s) => s.wall.id === 't')!
    const pieces = wallPieces(span, floor.openings, 3000, cornerReach(span.wall, floor.walls))
    expect(pieces).toEqual([
      { from: -50, to: 1500, bottom: 0, top: 3000 },
      { from: 1500, to: 2500, bottom: 0, top: 900 },
      { from: 1500, to: 2500, bottom: 2100, top: 3000 },
      { from: 2500, to: 4150, bottom: 0, top: 3000 },
    ])
  })
})

describe('design', () => {
  it('scales traced walls with a late calibration', () => {
    const floor = { ...box(), plan: { imageId: 'x', x: 0, y: 0, width: 100, height: 100, mmPerPx: 10, calibrated: false, opacity: 1, visible: true } }
    const scaled = calibrate(floor, 20)
    // Around the middle of the drawing, at 500.
    expect(scaled.walls[0]!.b.x).toBe(7700)
    expect(wallLength(scaled.walls[0]!)).toBe(8200)
    expect(scaled.plan).toMatchObject({ mmPerPx: 20, calibrated: true })
  })

  it('takes T junctions along when a wall slides', () => {
    const floor = { ...box(), walls: [...box().walls, wall('m', 2050, 0, 2050, 3100)] }
    const moved = slideWall(floor, floor.walls[0]!, { x: 0, y: -500 })
    expect(moved.walls.find((w) => w.id === 'm')!.a).toEqual({ x: 2050, y: -500 })
    expect(analyzeFloor(moved).rooms).toHaveLength(2)
  })

  it('drops openings of a deleted wall', () => {
    const floor: Floor = { ...box(), openings: [{ id: 'o', wallId: 't', type: 'door', at: 2000, width: 900, height: 2100, sill: 0, kind: 'existing' }] }
    expect(withWalls(floor, floor.walls.slice(1)).openings).toHaveLength(0)
  })
})

describe('cabinet', () => {
  it.each(Object.keys(CABINET_DEFAULT) as CabinetType[])('builds a valid %s with every solid inside its size', (type) => {
    const spec = CABINET_DEFAULT[type]
    expect(cabinetProblem(spec)).toBeNull()
    const build = buildCabinet(spec, { pricePerM2: 100_000 })
    expect(build.boxes.filter((b) => b.role === 'front')).toHaveLength(spec.doors + spec.drawers)
    for (const b of build.boxes.filter((b) => b.role !== 'top' && b.role !== 'handle')) {
      expect(Math.min(b.x, b.y, b.z)).toBeGreaterThanOrEqual(0)
      expect(b.x + b.w).toBeLessThanOrEqual(spec.width + 0.01)
      expect(b.y + b.h).toBeLessThanOrEqual(spec.height + 0.01)
      expect(b.z + b.d).toBeLessThanOrEqual(spec.depth + 0.01)
      expect(Math.min(b.w, b.h, b.d)).toBeGreaterThan(0)
    }
    expect(build.parts.every((p) => p.width > 0 && p.length <= 2440)).toBe(true)
    expect(build.cost.total).toBe(build.cost.material + build.cost.labor)
  })

  it('refuses doors a hinge cannot carry', () => {
    expect(cabinetProblem({ ...CABINET_DEFAULT.tall, width: 1200 })).toContain('700 mm')
  })

  it('nests pieces without overlap and inside the sheet', () => {
    const { parts } = buildCabinet(CABINET_DEFAULT.wardrobe, undefined)
    const { sheets, oversize } = nestParts([...parts, { name: 'Raksasa', qty: 1, length: 3000, width: 500 }])
    expect(oversize).toEqual(['Raksasa 3000 × 500'])
    expect(sheets.flatMap((s) => s.pieces)).toHaveLength(parts.reduce((n, p) => n + p.qty, 0))
    for (const { pieces } of sheets) {
      pieces.forEach((a, i) => {
        expect(a.x + a.length).toBeLessThanOrEqual(SHEET.length)
        expect(a.y + a.width).toBeLessThanOrEqual(SHEET.width)
        for (const b of pieces.slice(i + 1)) expect(a.x + a.length <= b.x || b.x + b.length <= a.x || a.y + a.width <= b.y || b.y + b.width <= a.y).toBe(true)
      })
    }
  })
})

describe('estimate', () => {
  const design = { floors: [apartmentFloor(catalog)] }
  const base = estimate(design, catalog, seedSettings.rates)

  it('adds up: lines to subtotal, cost plus overhead plus margin to price', () => {
    expect(base.lines.reduce((sum, l) => sum + l.price, 0)).toBe(base.subtotal)
    expect(base.direct + base.overhead + base.margin).toBe(base.subtotal)
    expect(base.margin / base.subtotal).toBeCloseTo(seedSettings.rates.margin, 2)
    expect(base.total).toBe(base.subtotal + base.tax)
  })

  it('reports what adding one object does', () => {
    const floor = design.floors[0]!
    const chair = floor.items.find((i) => i.assetId === 'chair-1')!
    const after = estimate({ floors: [{ ...floor, items: [...floor.items, { ...chair, id: 'extra' }] }] }, catalog, seedSettings.rates)
    const impact = compareEstimates(base, after)
    expect(impact.changes).toEqual([expect.objectContaining({ name: 'Ubud dining chair', before: 6, after: 7 })])
    expect(impact.costDelta).toBe(1_175_000)
    expect(compareEstimates(base, base)).toMatchObject({ changes: [], totalDelta: 0 })
  })

  it('charges for new walls only', () => {
    const lines = base.lines.filter((l) => l.group === 'structure')
    expect(lines.map((l) => l.name)).toEqual(['New partition wall'])
  })
})

describe('project', () => {
  const [apartment, office, kitchen, cafe] = seedProjects(catalog, NOW)
  it('derives the stage from what the client decided', () => {
    expect([apartment, office, kitchen, cafe].map((p) => stageOf(p!))).toEqual(['revise', 'review', 'approved', 'brief'])
  })

  it('finds every named room in the sample apartment', () => {
    expect(analyzeFloor(apartment!.design.floors[0]!).rooms.map((r) => r.settings.name).sort()).toEqual(['Bathroom', 'Kids bedroom', 'Kitchen', 'Living room', 'Main bedroom', 'Study'])
  })

  it('keeps every sample object out of the walls', () => {
    for (const p of [apartment!, office!, kitchen!]) {
      const floor = p.design.floors[0]!
      expect(floor.items.filter((i) => i.elevation < 2500 && wallThrough(floor, i)).map((i) => i.name)).toEqual([])
    }
  })

  it('withdraws the older offer when a newer one goes out', () => {
    const next = sendRevision(addRevision(office!, office!.design, office!.revisions[0]!.estimate, 'Kedua', 'r2', NOW), 'r2', NOW)
    expect(next.revisions.map((r) => r.status)).toEqual(['saved', 'sent'])
    expect(() => sendRevision(next, next.revisions[0]!.id, NOW)).toThrow('is newer')
    expect(() => decideRevision(next, 'r2', false, 'Client', '', NOW)).toThrow('needs to change')
  })
})

describe('plan reading', () => {
  /** Paints rectangles given in mm onto a white image at 10 mm per pixel. */
  function paint(w: number, h: number, bars: [number, number, number, number][]) {
    const [width, height] = [w / 10, h / 10]
    const data = new Uint8ClampedArray(width * height * 4).fill(255)
    for (const [x0, y0, x1, y1] of bars) for (let y = y0 / 10; y < y1 / 10; y++) for (let x = x0 / 10; x < x1 / 10; x++) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3)
    return { data, width, height }
  }

  it('reads solid walls, closes the corners and proposes the gap as an opening', () => {
    const image = paint(6000, 5000, [[500, 500, 5500, 650], [500, 4350, 2000, 4500], [2900, 4350, 5500, 4500], [500, 500, 650, 4500], [5350, 500, 5500, 4500]])
    const found = detectWalls(image, 10)
    expect(found.walls).toHaveLength(4)
    expect(found.openings).toEqual([expect.objectContaining({ width: 900 })])
    const rooms = analyzeFloor({ ...emptyFloor('x'), walls: found.walls.map((w, i) => ({ ...w, id: `${i}`, kind: 'existing' })) }).rooms
    expect(rooms).toHaveLength(1)
    expect(rooms[0]!.areaM2).toBeCloseTo(4.7 * 3.7, 0)
  })

  it('tells a window from a doorway by the glass line in the gap', () => {
    const gaps: [number, number, number, number][] = [[500, 500, 2000, 650], [2900, 500, 3600, 650], [4800, 500, 5500, 650], [3600, 570, 4800, 590]]
    expect(detectWalls(paint(6000, 1000, gaps), 10).openings.map((o) => [o.type, o.width])).toEqual([['door', 900], ['window', 1200]])
  })

  it('pairs double lines into walls', () => {
    const line = (x0: number, y0: number, x1: number, y1: number): [number, number, number, number] => [x0, y0, Math.max(x1, x0 + 20), Math.max(y1, y0 + 20)]
    const image = paint(6000, 5000, [line(500, 500, 5500, 0), line(650, 650, 5350, 0), line(500, 4480, 5500, 0), line(650, 4330, 5350, 0), line(500, 500, 0, 4500), line(650, 650, 0, 4350), line(5480, 500, 0, 4500), line(5330, 650, 0, 4350)])
    const found = detectWalls(image, 10)
    expect(found.walls).toHaveLength(4)
    expect(found.walls.every((w) => w.thickness === 150)).toBe(true)
  })

  it('reads DXF lines and closed polylines in real units', () => {
    const dxf = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '10', '0', '20', '0', '11', '4', '21', '0', '0', 'LWPOLYLINE', '90', '3', '70', '1', '10', '0', '20', '0', '10', '4', '20', '0', '10', '4', '20', '3', '0', 'ENDSEC', '0', 'EOF'].join('\n')
    const drawing = parseDxf(dxf)
    expect(drawing.segments).toHaveLength(4)
    const [a, b] = drawing.segments[0]!
    expect(b.x - a.x).toBeCloseTo(4000)
  })
})
