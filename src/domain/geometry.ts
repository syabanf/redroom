/** Plan coordinates in millimetres. x runs right, y runs down the drawing. */
export interface Point {
  x: number
  y: number
}

/** A plan point with a height. */
export interface Point3 extends Point {
  z: number
}

export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
export const subtract = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k })
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
export const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y

export function unit(a: Point, b: Point): Point {
  const length = distance(a, b) || 1
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
}

/** The left-hand normal of a direction in y-down space. */
export const normalOf = (d: Point): Point => ({ x: d.y, y: -d.x })

export function project(p: Point, a: Point, b: Point): { t: number; point: Point; distance: number } {
  const ab = subtract(b, a)
  const lengthSquared = dot(ab, ab)
  const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, dot(subtract(p, a), ab) / lengthSquared))
  const point = lerp(a, b, t)
  return { t, point, distance: distance(p, point) }
}

/** Where two segments cross, as positions along each. Null for parallel or separate segments. */
export function intersect(a: Point, b: Point, c: Point, d: Point): { t: number; u: number; point: Point } | null {
  const r = subtract(b, a)
  const s = subtract(d, c)
  const denominator = cross(r, s)
  if (Math.abs(denominator) < 1e-6) return null
  const t = cross(subtract(c, a), s) / denominator
  const u = cross(subtract(c, a), r) / denominator
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { t, u, point: lerp(a, b, t) }
}

/** Positive for clockwise on screen, because y runs down. */
export function signedArea(polygon: readonly Point[]): number {
  let sum = 0
  polygon.forEach((p, i) => {
    sum += cross(p, polygon[(i + 1) % polygon.length]!)
  })
  return sum / 2
}

export const perimeter = (polygon: readonly Point[]) =>
  polygon.reduce((sum, p, i) => sum + distance(p, polygon[(i + 1) % polygon.length]!), 0)

export function contains(polygon: readonly Point[], p: Point): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!
    const b = polygon[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** A point inside the polygon and outside its holes, near its middle, that also works for L and U shapes. */
export function interiorPoint(polygon: readonly Point[], holes: readonly (readonly Point[])[] = []): Point {
  const area = signedArea(polygon)
  const sum = polygon.reduce(
    (acc, p, i) => {
      const q = polygon[(i + 1) % polygon.length]!
      const k = cross(p, q)
      return { x: acc.x + (p.x + q.x) * k, y: acc.y + (p.y + q.y) * k }
    },
    { x: 0, y: 0 },
  )
  const centroid = scale(sum, 1 / (6 * area))
  if (contains(polygon, centroid) && !holes.some((h) => contains(h, centroid))) return centroid
  // Scan the horizontal line through the centroid and take the middle of its widest inside span.
  const y = centroid.y + 0.5
  const crossings = [polygon, ...holes]
    .flatMap((ring) => ring.flatMap((a, i) => {
      const b = ring[(i + 1) % ring.length]!
      return a.y > y !== b.y > y ? [a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)] : []
    }))
    .sort((m, n) => m - n)
  let best: [number, number] = [centroid.x, centroid.x]
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const span: [number, number] = [crossings[i]!, crossings[i + 1]!]
    if (span[1] - span[0] > best[1] - best[0]) best = span
  }
  return { x: (best[0] + best[1]) / 2, y }
}

/** Moves every edge inward by its own inset. `insets[i]` belongs to the edge from vertex i to i + 1. */
export function insetPolygon(polygon: readonly Point[], insets: readonly number[]): Point[] {
  const inwardSign = signedArea(polygon) > 0 ? -1 : 1
  const count = polygon.length
  const lines = polygon.map((a, i) => {
    const d = unit(a, polygon[(i + 1) % count]!)
    const offset = scale(normalOf(d), inwardSign * insets[i]!)
    return { origin: add(a, offset), end: add(polygon[(i + 1) % count]!, offset), d }
  })
  return lines.flatMap((line, i) => {
    const previous = lines[(i - 1 + count) % count]!
    const denominator = cross(previous.d, line.d)
    // Collinear neighbours: a thickness change makes a small step instead of a corner.
    if (Math.abs(denominator) < 1e-3) return distance(previous.end, line.origin) < 1 ? [line.origin] : [previous.end, line.origin]
    const t = cross(subtract(line.origin, previous.origin), line.d) / denominator
    return [add(previous.origin, scale(previous.d, t))]
  })
}

export function boundsOf(points: readonly Point[]) {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const maxX = Math.max(...xs)
  const maxY = Math.max(...ys)
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY, center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 } }
}
