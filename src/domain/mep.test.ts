import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { seedProjects, seedSettings } from '@/infrastructure/local/projectSeed'
import { calibrate, emptyFloor, type Floor } from './design'
import { dimensionChains } from './dimensions'
import { parseDxf } from './dxf'
import { writeDxf } from './dxfWrite'
import { estimate } from './estimate'
import { autoRoute, circuitsOf, mepOf, mepQuantities, movePoint, networkOf, portOf, supplyFor, type Mep, type MepPoint, type MepRun } from './mep'
import type { FixtureKind, System } from './mepCatalog'

let n = 0
const id = () => `id${n++}`
const point = (kind: FixtureKind, x: number, y: number, rating?: number): MepPoint => ({ id: `${kind}-${x}-${y}`, kind, x, y, height: 300, ...(rating !== undefined && { rating }) })
const run = (system: System, points: [number, number][], circuit = 0): MepRun => ({ id: id(), system, points: points.map(([x, y]) => ({ x, y })), height: 300, size: null, circuit })
const floorWith = (mep: Mep): Floor => ({ ...emptyFloor('Uji'), mep })
const joined = (kinds: [FixtureKind, number, number, number?][], system: System) => {
  const floor = floorWith({ points: kinds.map((k) => point(...k)), runs: [] })
  return { ...floor, mep: autoRoute(floor, system, id) }
}

describe('pipe networks', () => {
  it('adds up fixture units towards the meter and sizes each stretch', () => {
    // meter at 0, tee at 2000 to a tap, on to a second and third tap
    const mep: Mep = { points: [point('meter', 0, 0), point('tap', 2000, 1000), point('tap', 4000, 0), point('tap', 4000, 2000)], runs: [run('cold', [[0, 0], [4000, 0], [4000, 2000]]), run('cold', [[2000, 1000], [2000, 0]])] }
    const net = networkOf(mep, 'cold')
    expect(net.open).toEqual([])
    const at = (x: number, y: number) => net.edges.find((e) => Math.abs((e.a.x + e.b.x) / 2 - x) < 1 && Math.abs((e.a.y + e.b.y) / 2 - y) < 1)!
    expect([at(1000, 0).demand, at(3000, 0).demand, at(4000, 1000).demand, at(2000, 500).demand]).toEqual([7.5, 5, 2.5, 2.5])
    expect([at(1000, 0).size.name, at(4000, 1000).size.name]).toEqual(['3/4"', '1/2"'])
  })

  it('gives every closet a 4 inch drain', () => {
    const floor = joined([['stack', 0, 0], ['toilet', 3000, 0], ['basin', 0, 3000]], 'waste')
    const sizes = networkOf(mepOf(floor), 'waste').edges.map((e) => [e.demand, e.size.name])
    expect(sizes).toContainEqual([3, '4"'])
    expect(sizes).toContainEqual([1, '2"'])
  })

  it('passes the hot water through the heater to the cold side', () => {
    const points = [point('meter', 0, 0), point('heater', 3000, 0), point('shower', 6000, 0)]
    const heater = portOf(points[1]!, 'cold')
    const net = networkOf({ points, runs: [run('cold', [[0, 0], [heater.x, heater.y]])] }, 'cold')
    expect(net.edges[0]!.demand).toBe(1.5)
  })

  it('reports loose fixtures and keeps lines attached when one moves', () => {
    const floor = joined([['meter', 0, 0], ['tap', 3000, 2000]], 'cold')
    const mep = mepOf(floor)
    expect(networkOf(movePoint(mep, 'tap-3000-2000', { x: 3500, y: 2500 }), 'cold').open).toEqual([])
    expect(networkOf({ ...mep, runs: [] }, 'cold').open).toHaveLength(2)
    expect(() => autoRoute(floor, 'cold', id)).toThrow('already connected')
    expect(() => autoRoute(floorWith({ points: [point('tap', 0, 0)], runs: [] }), 'cold', id)).toThrow('Place a water tank')
  })

  it('routes every fixture whatever the layout', () => {
    for (let seed = 1; seed <= 40; seed++) {
      let s = seed
      const next = () => (s = (s * 48271) % 2147483647) % 9000
      const kinds = (['basin', 'sink', 'toilet', 'shower', 'washer', 'tap'] as const).map((k): [FixtureKind, number, number] => [k, next(), next()])
      const floor = joined([['meter', 0, 0], ...kinds], 'cold')
      expect(networkOf(mepOf(floor), 'cold').open).toEqual([])
    }
  })

  it('prices pipe by the metre with the drop to each fixture', () => {
    const floor = floorWith({ points: [point('meter', 0, 0), { ...point('tap', 5000, 0), height: 1300 }], runs: [run('cold', [[0, 0], [5000, 0]])] })
    expect(mepQuantities(floor).find((l) => l.key === 'mep:cold:1/2"')!.qty).toBe(6)
  })
})

describe('electrical groups', () => {
  it('splits lamps over breakers and gives heavy machines their own', () => {
    let floor = joined([['panel', 0, 0], ...Array.from({ length: 12 }, (_, i): [FixtureKind, number, number] => ['lamp', 1000 + i * 700, 2000]), ['heater', 8000, 6000], ['outlet', 5000, 6000], ['outlet', 6000, 6000]], 'light')
    floor = { ...floor, mep: autoRoute(floor, 'power', id) }
    const circuits = circuitsOf(mepOf(floor))
    expect(circuits.filter((c) => c.system === 'light').map((c) => c.points.length)).toEqual([10, 2])
    expect(circuits.filter((c) => c.system === 'power').map((c) => [c.points.length, c.watt, c.breaker, c.cable])).toEqual([[2, 400, 10, '3×2.5 mm²'], [1, 800, 10, '3×2.5 mm²']])
    expect(networkOf(mepOf(floor), 'power').open).toEqual([])
  })

  it('suggests a PLN step', () => {
    expect([supplyFor(1000), supplyFor(6000), supplyFor(1e6)]).toEqual([900, 5500, null])
  })
})

describe('drawings', () => {
  const catalog = seedCatalog()
  const project = seedProjects(catalog, '2026-01-10T03:00:00.000Z')[0]!
  const floor = project.design.floors[0]!

  it('dimensions add up to the overall size', () => {
    for (const { levels } of dimensionChains(floor)) {
      const overall = levels.at(-1)!
      for (const level of levels) expect(level.at(-1)! - level[0]!).toBeLessThanOrEqual(overall[1]! - overall[0]!)
      expect(levels.flat()).toEqual(levels.flatMap((l) => [...l].sort((a, b) => a - b)))
    }
    expect(dimensionChains(emptyFloor('Empty'))).toEqual([])
  })

  it('writes a DXF that reads back at the same size', () => {
    const { walls } = floor
    const read = parseDxf(writeDxf({ ...floor, items: [], openings: [], mep: undefined }))
    expect(read.segments).toHaveLength(walls.length * 4)
    expect(read.segments.filter((_, i) => i % 4 === 0).map(([a, b]) => Math.round(Math.hypot(a.x - b.x, a.y - b.y)))).toEqual(walls.map((w) => Math.round(Math.hypot(w.a.x - w.b.x, w.a.y - w.b.y))))
  })

  it('brings pipes into the budget and scales them with the plan', () => {
    const wet = { ...floor, mep: mepOf(joined([['meter', 0, 0], ['basin', 3000, 1000]], 'cold')) }
    const lines = estimate({ floors: [wet] }, catalog, seedSettings.rates).lines.filter((l) => l.group === 'mep')
    expect(lines.map((l) => l.key).sort()).toEqual(['mep:basin', 'mep:cold:1/2"', 'mep:meter'])
    const plan = { imageId: 'x', x: 0, y: 0, width: 100, height: 100, mmPerPx: 10, calibrated: true, opacity: 1, visible: true }
    expect(networkOf(mepOf(calibrate({ ...wet, plan }, 20)), 'cold').open).toEqual([])
  })
})
