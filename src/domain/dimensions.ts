import type { Floor, Wall } from './design'
import { boundsOf, type Point } from './geometry'

export type Side = 'top' | 'bottom' | 'left' | 'right'

/** Dimension lines along one side of the building, nearest first: outer wall and openings, every wall axis, overall. */
export interface DimensionChain {
  side: Side
  /** Outer face the lines stand away from. */
  edge: number
  levels: number[][]
}

/** Walls this close to the outermost axis count as the facade. */
const FACADE = 250
/** Ticks closer than this would print on top of each other. */
const MIN_GAP = 60

function ticks(values: readonly number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.filter((v, i) => i === 0 || v - sorted[i - 1]! >= MIN_GAP)
}

/** Builds the dimension lines of a plan from its straight walls. Slanted walls only count towards the overall size. */
export function dimensionChains(floor: Floor): DimensionChain[] {
  if (floor.walls.length === 0) return []
  const half = Math.max(...floor.walls.map((w) => w.thickness)) / 2
  const ends = floor.walls.flatMap((w) => [w.a, w.b])
  const { min, max } = extent(ends)
  const runsAlong = (axis: 'x' | 'y') => (w: Wall) => Math.abs(w.a[axis === 'x' ? 'y' : 'x'] - w.b[axis === 'x' ? 'y' : 'x']) < 1

  return (['top', 'bottom', 'left', 'right'] as const).map((side) => {
    const along = side === 'top' || side === 'bottom' ? 'x' : 'y'
    const across = along === 'x' ? 'y' : 'x'
    const outer = side === 'top' || side === 'left' ? min[across] : max[across]
    const facade = floor.walls.filter((w) => runsAlong(along)(w) && Math.abs(w.a[across] - outer) <= FACADE)
    const openings = floor.openings.flatMap((o) => {
      const wall = facade.find((w) => w.id === o.wallId)
      if (!wall) return []
      const way = wall.b[along] >= wall.a[along] ? 1 : -1
      return [wall.a[along] + way * (o.at - o.width / 2), wall.a[along] + way * (o.at + o.width / 2)]
    })
    const levels = [
      ticks([...facade.flatMap((w) => [w.a[along], w.b[along]]), ...openings]),
      ticks(floor.walls.filter(runsAlong(across)).map((w) => w.a[along])),
      [min[along] - half, max[along] + half],
    ].filter((level, i, all) => level.length > 1 && !all.slice(0, i).some((other) => other.length === level.length && other.every((v, k) => Math.abs(v - level[k]!) < 1)))
    return { side, edge: outer + (side === 'top' || side === 'left' ? -half : half), levels }
  })
}

const extent = (points: readonly Point[]) => {
  const { center, width, height } = boundsOf(points)
  return { min: { x: center.x - width / 2, y: center.y - height / 2 }, max: { x: center.x + width / 2, y: center.y + height / 2 } }
}

/** Clear width and depth of a room between its finished walls. */
export function clearSize(inner: readonly Point[]): { width: number; depth: number } {
  const { width, height } = boundsOf(inner)
  return { width, depth: height }
}
