import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { seedProjects } from '@/infrastructure/local/projectSeed'
import { parseAmount } from '@/lib/format'
import { buildModel } from './bim'
import { buildCabinet, CABINET_DEFAULT, cabinetProblem, type CabinetSpec } from './cabinet'
import { calibrate, emptyFloor, moveCorner, openArea, wallLength, type Floor, type Opening, type Wall } from './design'
import { estimate } from './estimate'
import { draftContract, issueInvoice, removePayment, saveContract, setContractStatus, type Finance } from './finance'
import { mergePaints, readImport } from './master'
import { edgesWithDrops, mepQuantities } from './mep'
import { addRevision, decideRevision, restoreRevision, sendRevision } from './project'
import { analyzeFloor, cornerReach, roomQuantities, syncRooms, wallPieces } from './rooms'

const NOW = '2026-01-10T03:00:00.000Z'
const catalog = seedCatalog()
const start = seedProjects(catalog, NOW)[0]!
const wall = (id: string, ax: number, ay: number, bx: number, by: number, kind: Wall['kind'] = 'existing'): Wall => ({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness: 100, kind })
const loop = (id: string, x: number, y: number, w: number, h: number) => [wall(`${id}t`, x, y, x + w, y), wall(`${id}r`, x + w, y, x + w, y + h), wall(`${id}b`, x + w, y + h, x, y + h), wall(`${id}l`, x, y + h, x, y)]
const hall = (...more: Wall[]): Floor => ({ ...emptyFloor('Uji'), height: 2800, walls: [...loop('h', 0, 0, 8000, 6000), ...more] })
const opening = (patch: Partial<Opening>): Opening => ({ id: 'o', wallId: 'ht', type: 'door', at: 2000, width: 1000, height: 2100, sill: 0, kind: 'existing', ...patch })

describe('rooms inside rooms', () => {
  it('keeps the name and finishes when a core is drawn in the middle', () => {
    const before = syncRooms(hall())
    const lobby = { ...before, rooms: before.rooms.map((r) => ({ ...r, name: 'Lobby', floorId: 'marmer' })) }
    const after = syncRooms({ ...lobby, walls: hall(...loop('c', 3000, 2000, 2000, 2000)).walls }, lobby)
    const rooms = analyzeFloor(after).rooms.toSorted((a, b) => b.areaM2 - a.areaM2)
    expect(rooms.map((r) => r.settings.name)).toEqual(['Lobby', 'Room 1'])
    // The next edit has no older floor to look at and must agree.
    expect(syncRooms(after).rooms).toEqual(after.rooms)
  })

  it('counts a wall that links a shaft to the outer wall once', () => {
    const floor = hall(...loop('c', 3500, 2500, 1000, 1000), wall('link', 0, 3000, 3500, 3000))
    const analysis = analyzeFloor(floor)
    const room = analysis.rooms.toSorted((a, b) => b.areaM2 - a.areaM2)[0]!
    expect(roomQuantities(room, analysis, floor).wallM2).toBeCloseTo((room.perimeterMm * 2800) / 1e6, 6)
  })
})

describe('openings', () => {
  it('counts overlapping openings once and nothing above the ceiling', () => {
    expect(openArea([opening({}), opening({ at: 2500 })], 2800)).toBe(1500 * 2100)
    expect(openArea([opening({ sill: 900, height: 5000 })], 2800)).toBe(1000 * 1900)
    expect(openArea([opening({ sill: 2400 })], 2000)).toBe(0)
  })

  it('leaves a window over a door open', () => {
    const floor: Floor = { ...hall(), openings: [opening({}), opening({ id: 'p', type: 'window', sill: 2300, height: 300 })] }
    const span = analyzeFloor(floor).spans.find((s) => s.wall.id === 'ht')!
    const pieces = wallPieces(span, floor.openings, 2800, cornerReach(span.wall, floor.walls))
    expect(pieces.filter((p) => p.from === 1500).map((p) => [p.bottom, p.top])).toEqual([[2100, 2300], [2600, 2800]])
  })

  it('prices and models a door that is taller than the lowered ceiling', () => {
    const floor: Floor = { ...hall(wall('n', 0, 9000, 1000, 9000, 'new')), height: 2000, openings: [opening({ wallId: 'n', at: 500, width: 900, height: 2300 }), opening({ id: 'w', type: 'window', sill: 2400, height: 300 })] }
    expect(estimate({ floors: [floor] }, catalog, start.rates).lines.find((l) => l.key.startsWith('wall:'))!.qty).toBeCloseTo(0.2, 6)
    const { elements } = buildModel({ floors: [floor] }, catalog)
    expect(elements.some((e) => e.id === 'w')).toBe(false)
    expect(elements.flatMap((e) => e.solids).every((s) => s.kind === 'tube' || s.top > s.bottom)).toBe(true)
  })

  it('stay in place when either end of their wall moves', () => {
    const floor: Floor = { ...hall(), openings: [opening({ wallId: 'hr', at: 3000 })] }
    const place = (f: Floor) => {
      const w = f.walls.find((x) => x.id === 'hr')!
      return w.a.y + f.openings[0]!.at
    }
    expect(place(moveCorner(floor, { x: 8000, y: 0 }, { x: 8000, y: -1000 }))).toBeCloseTo(3000, 6)
    expect(place(moveCorner(floor, { x: 8000, y: 6000 }, { x: 8000, y: 7000 }))).toBeCloseTo(3000, 6)
  })

  it('stay inside a wall that a new scale makes short', () => {
    const plan = { imageId: 'x', x: 0, y: 0, width: 800, height: 600, mmPerPx: 10, calibrated: false, opacity: 1, visible: true }
    const floor = calibrate({ ...hall(), plan, openings: [opening({ at: 500, width: 900 })] }, 5)
    const [o, w] = [floor.openings[0]!, floor.walls[0]!]
    expect(o.at - o.width / 2).toBeGreaterThanOrEqual(0)
    expect(o.at + o.width / 2).toBeLessThanOrEqual(wallLength(w))
    expect(floor.plan!.x + (floor.plan!.width * floor.plan!.mmPerPx) / 2).toBe(4000)
  })
})

it('saves a changed ceiling height in a revision before restoring', () => {
  const total = estimate(start.design, catalog, start.rates)
  const saved = addRevision(start, start.design, total, '', 'r-uji', NOW)
  const higher = { ...saved, design: { floors: saved.design.floors.map((f) => ({ ...f, height: 3500 })) } }
  const restored = restoreRevision(higher, 'r-uji', total, 'r-aman', NOW)
  expect(restored.revisions.at(-1)!.design.floors[0]!.height).toBe(3500)
})

it('builds every cabinet it accepts from parts with a real size', () => {
  let accepted = 0
  for (const type of ['base', 'wall', 'tall', 'wardrobe'] as const)
    for (const width of [300, 800, 1800, 6000]) for (const height of [300, 480, 860, 3000]) for (const depth of [200, 600])
      for (const doors of [0, 1, 4]) for (const drawers of [0, 1, 3, 8]) for (const sections of [0, 1, 8]) for (const plinth of [0, 100, 300]) {
        const spec: CabinetSpec = { ...CABINET_DEFAULT[type], width, height, depth, doors, drawers, sections, plinth }
        if (cabinetProblem(spec)) continue
        accepted++
        const built = buildCabinet(spec, undefined)
        const label = JSON.stringify(spec)
        expect(built.cost.total, label).toBeGreaterThan(0)
        expect(built.parts.every((p) => p.length > 0 && p.width > 0 && p.qty > 0), label).toBe(true)
        expect(built.boxes.every((b) => b.w > 0 && b.h > 0 && b.d > 0), label).toBe(true)
      }
  expect(accepted).toBeGreaterThan(100)
})

it('drops to a fixture once, however many pipes meet there', () => {
  const point = (id: string, kind: 'riser' | 'sprinkler', x: number) => ({ id, kind, x, y: 0, height: kind === 'riser' ? 2500 : 1800 })
  const mep = { points: [point('a', 'riser', 0), point('b', 'sprinkler', 2000), point('c', 'sprinkler', 4000)], runs: [{ id: 'r', system: 'fire' as const, points: [{ x: 0, y: 0 }, { x: 4000, y: 0 }], height: 2500, size: null, circuit: 0 }] }
  expect(edgesWithDrops(mep, 'fire').flatMap((e) => e.drops.map((p) => p.id))).toEqual(['b', 'c'])
  const metres = mepQuantities({ ...emptyFloor('Uji'), mep }).filter((l) => l.key.startsWith('mep:fire')).reduce((sum, l) => sum + l.qty, 0)
  expect(metres).toBeCloseTo(4 + 2 * 0.7, 6)
})

describe('money', () => {
  let n = 0
  const id = () => `id-${n++}`
  const contract = { ...draftContract(start, '2026-01-10', id), value: 100_000_000 }
  const finance = saveContract({ contracts: [], invoices: [] } as unknown as Finance, contract)

  it('refuses to drop a milestone that a term waits for', () => {
    expect(() => saveContract(finance, { ...finance.contracts[0]!, milestones: contract.milestones.slice(0, -1) })).toThrow('Final payment')
  })

  it('takes the tax rate from the price the client agreed to', () => {
    const revised = addRevision(start, start.design, estimate(start.design, catalog, { ...start.rates, tax: 0.11 }), '', 'r-uji', NOW)
    const agreed = decideRevision(sendRevision(revised, 'r-uji', NOW), 'r-uji', true, 'Client', '', NOW)
    expect(draftContract({ ...agreed, rates: { ...agreed.rates, tax: 0.12 } }, '2026-01-10', id).tax).toBe(0.11)
  })

  it('keeps the payments of a cancelled contract', () => {
    const billed = issueInvoice(finance, contract.id, contract.terms[0]!.id, 'inv', '2026-01-10')
    const paid = { ...billed, invoices: billed.invoices.map((i) => ({ ...i, payments: [{ id: 'p', date: '2026-01-10', amount: i.amount, method: 'Transfer', note: '' }] })) } as Finance
    expect(removePayment(paid, 'inv', 'p').invoices[0]!.payments).toEqual([])
    expect(() => removePayment(setContractStatus(paid, contract.id, 'cancelled'), 'inv', 'p')).toThrow('not active')
  })

  it('reads rupiah with a dot after Rp and thousands grouped either way', () => {
    expect(parseAmount('Rp. 1.250.000')).toBe(1_250_000)
    expect(parseAmount('Rp 1.250.000,00')).toBe(1_250_000)
    expect(parseAmount('1.800')).toBe(1800)
    expect(parseAmount('1,250')).toBe(1250)
  })
})

it('imports a paint without touching a finish of the same name', () => {
  const finish = catalog.materials.find((m) => m.id === 'fin-black')!
  const merged = mergePaints(catalog.materials, readImport('paints', [['Name', 'Hex', 'Price per m2'], [finish.name, '#112233', '5000']]), () => 'baru')
  expect(merged.find((m) => m.id === 'fin-black')).toEqual(finish)
  expect(merged.find((m) => m.id === 'baru')!.color).toBe('#112233')
})
