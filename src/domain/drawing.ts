import type { Point } from './geometry'

/** A plan made of lines, in millimetres with y down and a small margin around it. */
export interface LineDrawing {
  segments: [Point, Point][]
  width: number
  height: number
}

/** Moves lines from anywhere on the site to a sheet that starts at zero. */
export function fitDrawing(segments: readonly (readonly [Point, Point])[]): LineDrawing {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const p of segments.flat()) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const pad = 0.04 * Math.max(maxX - minX, maxY - minY, 1)
  const move = (p: Point): Point => ({ x: p.x - minX + pad, y: p.y - minY + pad })
  return { segments: segments.map(([a, b]) => [move(a), move(b)]), width: maxX - minX + 2 * pad, height: maxY - minY + 2 * pad }
}

/**
 * Cuts triangles with a horizontal plane, like the section an architect draws as a floor plan.
 * `positions` holds nine numbers per triangle with Y up. The result reads x to the right and z down.
 */
export function sliceTriangles(positions: ArrayLike<number>, y: number): [Point, Point][] {
  const segments: [Point, Point][] = []
  for (let t = 0; t + 8 < positions.length; t += 9) {
    const cuts: Point[] = []
    for (let i = 0; i < 3; i++) {
      const [a, b] = [t + i * 3, t + ((i + 1) % 3) * 3]
      const [ay, by] = [positions[a + 1]! - y, positions[b + 1]! - y]
      if (ay >= 0 === by >= 0) continue
      const k = ay / (ay - by)
      cuts.push({ x: positions[a]! + k * (positions[b]! - positions[a]!), y: positions[a + 2]! + k * (positions[b + 2]! - positions[a + 2]!) })
    }
    if (cuts.length === 2) segments.push([cuts[0]!, cuts[1]!])
  }
  return segments
}

/** Millimetres per unit, guessed from the longest side. glTF is in metres, but many exporters keep mm or cm. */
export const unitOf = (longestSide: number) => (longestSide > 2000 ? 1 : longestSide > 150 ? 10 : 1000)
