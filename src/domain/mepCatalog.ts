/** Systems, connection points, sizes and unit prices for plumbing, electrical, cooling and sprinklers. */
export const SYSTEMS = ['cold', 'hot', 'waste', 'light', 'power', 'ac', 'fire'] as const
export type System = (typeof SYSTEMS)[number]

export const SYSTEM_LABEL: Record<System, string> = { cold: 'Cold water', hot: 'Hot water', waste: 'Waste water', light: 'Lighting', power: 'Outlet', ac: 'HVAC', fire: 'Sprinkler' }
export const DEMAND_UNIT: Record<System, string> = { cold: 'FU', hot: 'FU', waste: 'DFU', light: 'W', power: 'W', ac: 'HP', fire: 'heads' }

export type MepGroup = 'plumbing' | 'electrical' | 'hvac' | 'fire'
export const MEP_GROUPS: Record<MepGroup, { label: string; systems: readonly System[] }> = {
  plumbing: { label: 'Plumbing', systems: ['cold', 'hot', 'waste'] },
  electrical: { label: 'Electrical', systems: ['light', 'power'] },
  hvac: { label: 'HVAC', systems: ['ac'] },
  fire: { label: 'Sprinkler', systems: ['fire'] },
}

export type FixtureKind =
  | 'meter' | 'heater' | 'basin' | 'sink' | 'shower' | 'toilet' | 'washer' | 'tap' | 'drain' | 'stack'
  | 'panel' | 'lamp' | 'switch' | 'exhaust' | 'outlet' | 'ac' | 'outdoor' | 'riser' | 'sprinkler'

interface Fixture {
  label: string
  /** Prefix of its number on the drawing. */
  tag: string
  group: MepGroup
  /** Fixture units per system. Electrical ports take their load from the rating instead. */
  ports: Partial<Record<System, number>>
  /** Systems this point feeds, or drains into it for waste. */
  source?: readonly System[]
  /** Connection height above the floor, or below the ceiling when negative. */
  height: number
  /** Box in the 3D view, in mm. */
  size: readonly [w: number, d: number, h: number]
  /** `watt` turns one unit of the rating into electrical load. */
  rating?: { unit: 'W' | 'HP'; usual: number; watt: number }
  material: number
  labor: number
}

export const FIXTURES: Record<FixtureKind, Fixture> = {
  meter: { label: 'Water tank or meter', tag: 'MT', group: 'plumbing', ports: { cold: 0 }, source: ['cold'], height: 600, size: [900, 900, 1200], material: 350_000, labor: 250_000 },
  heater: { label: 'Water heater', tag: 'WH', group: 'plumbing', ports: { cold: 0, hot: 0, power: 0 }, source: ['hot'], height: 1700, size: [400, 400, 450], rating: { unit: 'W', usual: 800, watt: 1 }, material: 185_000, labor: 200_000 },
  basin: { label: 'Washbasin', tag: 'WB', group: 'plumbing', ports: { cold: 0.75, hot: 0.75, waste: 1 }, height: 550, size: [180, 120, 120], material: 145_000, labor: 125_000 },
  sink: { label: 'Kitchen sink', tag: 'SN', group: 'plumbing', ports: { cold: 1.1, hot: 1.1, waste: 2 }, height: 550, size: [180, 120, 120], material: 155_000, labor: 125_000 },
  shower: { label: 'Shower', tag: 'SH', group: 'plumbing', ports: { cold: 1.5, hot: 1.5, waste: 2 }, height: 1000, size: [160, 100, 160], material: 165_000, labor: 135_000 },
  toilet: { label: 'Toilet', tag: 'WC', group: 'plumbing', ports: { cold: 2.5, waste: 3 }, height: 200, size: [180, 120, 120], material: 175_000, labor: 150_000 },
  washer: { label: 'Washing machine', tag: 'WM', group: 'plumbing', ports: { cold: 4, waste: 3 }, height: 900, size: [140, 100, 140], material: 135_000, labor: 115_000 },
  tap: { label: 'Tap', tag: 'TP', group: 'plumbing', ports: { cold: 2.5 }, height: 700, size: [80, 80, 80], material: 85_000, labor: 75_000 },
  drain: { label: 'Floor drain', tag: 'FD', group: 'plumbing', ports: { waste: 2 }, height: 0, size: [120, 120, 40], material: 95_000, labor: 90_000 },
  stack: { label: 'Waste stack', tag: 'ST', group: 'plumbing', ports: { waste: 0 }, source: ['waste'], height: 60, size: [200, 200, 2400], material: 420_000, labor: 300_000 },
  panel: { label: 'Electrical panel', tag: 'PL', group: 'electrical', ports: { light: 0, power: 0 }, source: ['light', 'power'], height: 1600, size: [400, 120, 500], material: 850_000, labor: 450_000 },
  lamp: { label: 'Lamp', tag: 'L', group: 'electrical', ports: { light: 0 }, height: -30, size: [140, 140, 40], rating: { unit: 'W', usual: 12, watt: 1 }, material: 65_000, labor: 85_000 },
  switch: { label: 'Switch', tag: 'S', group: 'electrical', ports: { light: 0 }, height: 1200, size: [80, 40, 120], material: 45_000, labor: 65_000 },
  exhaust: { label: 'Exhaust fan', tag: 'EF', group: 'electrical', ports: { light: 0 }, height: -200, size: [250, 250, 120], rating: { unit: 'W', usual: 25, watt: 1 }, material: 75_000, labor: 95_000 },
  outlet: { label: 'Outlet', tag: 'SO', group: 'electrical', ports: { power: 0 }, height: 300, size: [80, 40, 80], rating: { unit: 'W', usual: 200, watt: 1 }, material: 55_000, labor: 75_000 },
  ac: { label: 'AC indoor', tag: 'AC', group: 'hvac', ports: { ac: 0, power: 0 }, height: -400, size: [850, 220, 300], rating: { unit: 'HP', usual: 1, watt: 800 }, material: 120_000, labor: 350_000 },
  outdoor: { label: 'AC outdoor', tag: 'OD', group: 'hvac', ports: { ac: 0 }, source: ['ac'], height: 300, size: [800, 300, 600], material: 180_000, labor: 250_000 },
  riser: { label: 'Sprinkler riser', tag: 'RS', group: 'fire', ports: { fire: 0 }, source: ['fire'], height: 1200, size: [160, 160, 2400], material: 950_000, labor: 450_000 },
  sprinkler: { label: 'Sprinkler head', tag: 'SP', group: 'fire', ports: { fire: 1 }, height: -50, size: [70, 70, 60], material: 110_000, labor: 95_000 },
}
export const FIXTURE_KINDS = Object.keys(FIXTURES) as FixtureKind[]

export interface Size {
  name: string
  /** Most this size carries, in the unit of its system. */
  max: number
  /** Outside diameter in the 3D view, in mm. */
  diameter: number
  /** Per metre. */
  material: number
  labor: number
}

/**
 * First-pass sizes. Water and drains follow fixture units, cables the breaker behind them at 220 V,
 * sprinklers the light-hazard pipe schedule. An engineer still has to check pressure, slope and voltage drop.
 */
export const SIZES: Record<System, readonly Size[]> = {
  cold: [
    { name: '1/2"', max: 4, diameter: 21, material: 14_000, labor: 22_000 },
    { name: '3/4"', max: 10, diameter: 27, material: 19_000, labor: 24_000 },
    { name: '1"', max: 25, diameter: 33, material: 28_000, labor: 27_000 },
    { name: '1 1/4"', max: 50, diameter: 42, material: 39_000, labor: 31_000 },
    { name: '1 1/2"', max: 90, diameter: 48, material: 48_000, labor: 35_000 },
  ],
  hot: [
    { name: '1/2"', max: 4, diameter: 21, material: 32_000, labor: 32_000 },
    { name: '3/4"', max: 10, diameter: 27, material: 46_000, labor: 35_000 },
    { name: '1"', max: 25, diameter: 33, material: 68_000, labor: 39_000 },
    { name: '1 1/4"', max: 50, diameter: 42, material: 98_000, labor: 44_000 },
  ],
  waste: [
    { name: '2"', max: 6, diameter: 60, material: 34_000, labor: 32_000 },
    { name: '3"', max: 14, diameter: 89, material: 58_000, labor: 38_000 },
    { name: '4"', max: 160, diameter: 114, material: 86_000, labor: 45_000 },
  ],
  light: [
    { name: '2×1.5 mm²', max: 1760, diameter: 20, material: 13_500, labor: 12_000 },
    { name: '2×2.5 mm²', max: 2816, diameter: 20, material: 19_500, labor: 13_000 },
  ],
  power: [
    { name: '3×2.5 mm²', max: 2816, diameter: 20, material: 24_500, labor: 14_000 },
    { name: '3×4 mm²', max: 3520, diameter: 25, material: 36_500, labor: 16_000 },
    { name: '3×6 mm²', max: 5632, diameter: 25, material: 53_000, labor: 19_000 },
  ],
  ac: [
    { name: '1/4"+3/8"', max: 1, diameter: 35, material: 95_000, labor: 45_000 },
    { name: '1/4"+1/2"', max: 1.5, diameter: 40, material: 115_000, labor: 48_000 },
    { name: '1/4"+5/8"', max: 2.5, diameter: 45, material: 145_000, labor: 52_000 },
    { name: '3/8"+3/4"', max: 5, diameter: 55, material: 205_000, labor: 60_000 },
  ],
  fire: [
    { name: '1"', max: 2, diameter: 33, material: 62_000, labor: 45_000 },
    { name: '1 1/4"', max: 3, diameter: 42, material: 78_000, labor: 49_000 },
    { name: '1 1/2"', max: 5, diameter: 48, material: 92_000, labor: 53_000 },
    { name: '2"', max: 10, diameter: 60, material: 128_000, labor: 62_000 },
    { name: '2 1/2"', max: 30, diameter: 76, material: 175_000, labor: 74_000 },
  ],
}

/** Breaker steps in ampere. */
export const BREAKERS = [6, 10, 16, 20, 32] as const
