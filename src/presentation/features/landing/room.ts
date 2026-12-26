import type { Detail } from '@/domain/detail'

/** Corners in metres as the 3D scene has them: x to the right, y away from the glass, z up. */
type Box = readonly [from: readonly [number, number, number], to: readonly [number, number, number]]

export interface Spot extends Detail {
  id: string
  /** Everything a pointer can hit. The marker sits in the middle of the first box. */
  boxes: readonly Box[]
}

const FLOOR = 4.595
const chair = (x: number, y: number): Box => [[x, y, FLOOR], [x + 0.48, y + 0.52, 5.41]]
const finish = (kind: string, title: string, color: string, material: string, thickness: string, price: string, boxes: readonly Box[], id: string): Spot =>
  ({ id, kind, title, color, boxes, rows: [['Material', material], ['Thickness', thickness]], price: { label: 'Example price per m²', value: price } })
const object = (id: string, kind: string, title: string, color: string, material: string, size: string, price: string, boxes: readonly Box[]): Spot =>
  ({ id, kind, title, color, boxes, rows: [['Material', material], ['Size', size]], price: { label: 'Example price per unit', value: price } })

/** The living room behind the glass. Every box matches an object in the rendered scene. */
export const SPOTS: readonly Spot[] = [
  object('sofa-3', 'Sofa', 'Lembang sofa, 3 seats', '#8d8a80', 'Woven fabric, oak frame', '2200 × 920 × 800 mm', 'Rp 9,850,000', [[[-1.26, 6.15, FLOOR], [-0.34, 8.35, 5.42]]]),
  object('sofa-2', 'Sofa', 'Lembang sofa, 2 seats', '#b9ab97', 'Woven fabric, oak frame', '1600 × 900 × 800 mm', 'Rp 7,450,000', [[[1.4, 5.5, FLOOR], [3, 6.4, 5.42]]]),
  object('table', 'Table', 'Dining table for 6', '#b98855', 'Solid wood', '1800 × 900 × 750 mm', 'Rp 6,900,000', [[[2.6, 6.65, FLOOR], [4.4, 7.55, 5.34]]]),
  object('coffee', 'Table', 'Round coffee table', '#a87647', 'Solid wood', '900 × 900 × 380 mm', 'Rp 2,450,000', [[[-2.7, 6.8, FLOOR], [-1.8, 7.7, 4.98]]]),
  object('plant', 'Decor', 'Fiddle-leaf fig', '#3f6b3c', 'Live plant, ceramic pot', '700 × 700 × 1700 mm', 'Rp 750,000', [[[-0.5, 5.05, FLOOR], [0.1, 5.65, 6.17]]]),
  object('chair', 'Chair', 'Ubud dining chair', '#c79a68', 'Solid wood', '480 × 520 × 820 mm', 'Rp 1,150,000', [chair(2.71, 7.44), chair(3.26, 7.44), chair(3.81, 7.44), chair(2.71, 6.24), chair(3.26, 6.24), chair(3.81, 6.24)]),
  object('pendant', 'Lighting', 'Dome pendant lamp', '#22262b', 'Painted steel', '480 × 480 × 900 mm', 'Rp 1,350,000', [[[2.91, 6.86, 6.49], [3.39, 7.34, 7.35]], [[3.61, 6.86, 6.49], [4.09, 7.34, 7.35]]]),
  object('lamp', 'Lighting', 'Floor lamp', '#c9a35b', 'Steel, linen shade', '420 × 420 × 1650 mm', 'Rp 1,850,000', [[[4.85, 5.3, FLOOR], [5.25, 5.7, 6.24]]]),
  object('tv', 'Appliance', 'TV, 55 inch', '#121418', 'Glass, aluminium', '1230 × 80 × 720 mm', 'Rp 7,250,000', [[[-4.24, 6.63, 5.49], [-4.15, 7.87, 6.22]]]),
  object('tv-unit', 'Storage', 'Low TV cabinet', '#8a5a35', 'Plywood 18 mm, walnut finish', '1800 × 420 × 480 mm', 'Rp 4,650,000', [[[-4.24, 6.35, FLOOR], [-3.82, 8.15, 5.07]]]),
  object('rug', 'Decor', 'Woven rug', '#d8cdbd', 'Wool blend', '2400 × 1700 × 12 mm', 'Rp 2,650,000', [[[-3.1, 6.05, FLOOR], [-1.4, 8.45, 4.62]]]),
  object('art', 'Decor', 'Framed abstract print', '#a33a22', 'Paper print, black oak frame', '2500 × 1300 × 80 mm', 'Rp 3,200,000', [[[-0.6, 9.36, 5.6], [1.9, 9.45, 6.9]]]),
  finish('Wall', 'Slatted wood panel', '#a87647', 'WPC slats, wood look', '21 mm', 'Rp 410,000', [[[-4.9, 9.4, FLOOR], [-0.6, 9.6, 7.35]], [[-0.6, 9.45, FLOOR], [6.4, 9.6, 7.35]]], 'slats'),
  finish('Wall', 'Terracotta paint', '#a33a22', 'Interior paint, 2 coats', '0.1 mm', 'Rp 56,000', [[[-5, 3.7, FLOOR], [-4.9, 9.7, 7.35]], [[6.4, 3.7, FLOOR], [6.5, 9.7, 7.35]]], 'paint'),
  finish('Floor', 'Oak vinyl plank', '#c8a477', 'SPC vinyl, oak look', '5 mm', 'Rp 260,000', [[[-5, 3.7, 4.55], [6.5, 9.7, FLOOR]]], 'floor'),
]

/** Where the visitor stands and looks when the flight through the glass ends, in the same metres. */
export const STAND = { at: [1.2, 5.1, 6.15], look: [-2.4, 7.5, 5.8] } as const
/** Width of one flight frame and its focal length at the end, in frame pixels: a 90° view. */
export const LENS = { width: 1440, height: 900, focal: 720 } as const
