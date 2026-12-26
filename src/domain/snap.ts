import type { AssetCategory } from './catalog'
import { footprint, wallLength, type Floor, type PlacedItem, type Wall } from './design'
import { add, cross, distance, dot, normalOf, project, scale, subtract, unit, type Point } from './geometry'

const GRID = 50
export const toGrid = (value: number) => Math.round(value / GRID) * GRID

const HUGS_WALL: readonly AssetCategory[] = ['storage', 'bed', 'sanitary', 'appliance']
export const hugsWall = (category: AssetCategory | null) => category === null || HUGS_WALL.includes(category)

/**
 * Where a wall end lands while drawing: an existing corner first, then a point on a wall,
 * then level with `from`, then the grid.
 */
export function snapWallPoint(floor: Floor, p: Point, reach: number, from: Point | null, ignore?: Point): { point: Point; joined: boolean } {
  const corners = floor.walls.flatMap((w) => [w.a, w.b]).filter((c) => !ignore || distance(c, ignore) > 1)
  const corner = corners.sort((a, b) => distance(a, p) - distance(b, p))[0]
  if (corner && distance(corner, p) < reach) return { point: corner, joined: true }

  let target = p
  if (from) {
    const d = subtract(p, from)
    if (Math.abs(d.x) < Math.abs(d.y) * 0.12) target = { x: from.x, y: toGrid(p.y) }
    else if (Math.abs(d.y) < Math.abs(d.x) * 0.12) target = { x: toGrid(p.x), y: from.y }
  }
  const onWall = floor.walls
    .filter((w) => !ignore || (distance(w.a, ignore) > 1 && distance(w.b, ignore) > 1))
    .map((w) => project(target, w.a, w.b))
    .sort((a, b) => a.distance - b.distance)[0]
  if (onWall && onWall.distance < reach) return { point: onWall.point, joined: true }
  // Line up with a corner elsewhere, so opposite walls end level.
  const level = (axis: 'x' | 'y') => corners.find((c) => Math.abs(c[axis] - target[axis]) < reach / 2)?.[axis] ?? toGrid(target[axis])
  if (target !== p && from) return { point: target.x === from.x ? { x: from.x, y: level('y') } : { x: level('x'), y: from.y }, joined: false }
  return { point: { x: level('x'), y: level('y') }, joined: false }
}

/** Places an item: flush against a nearby wall with its back to it, or on the grid. */
export function snapItem(floor: Floor, item: PlacedItem, p: Point, hug: boolean): PlacedItem {
  const free = { ...item, x: toGrid(p.x), y: toGrid(p.y) }
  if (!hug) return free
  const near = floor.walls
    .map((wall) => ({ wall, hit: project(p, wall.a, wall.b) }))
    .filter(({ wall, hit }) => hit.t > 0 && hit.t < 1 && hit.distance < wall.thickness / 2 + item.d / 2 + 300)
    .sort((a, b) => a.hit.distance - a.wall.thickness / 2 - (b.hit.distance - b.wall.thickness / 2))[0]
  if (!near) return free

  const along = unit(near.wall.a, near.wall.b)
  const normal = normalOf(along)
  const side = dot(subtract(p, near.wall.a), normal) >= 0 ? 1 : -1
  const out = scale(normal, side)
  // At rotation 0 an item faces down the plan, so its front is (0, 1).
  const rotation = (Math.round((Math.atan2(-out.x, out.y) * 180) / Math.PI) + 360) % 360
  let center = add(near.hit.point, scale(out, near.wall.thickness / 2 + item.d / 2))
  for (const other of floor.walls) {
    const d = unit(other.a, other.b)
    const turn = cross(along, d)
    if (Math.abs(turn) < 0.5) continue
    const reach = cross(subtract(other.a, center), d) / turn
    const hit = project(add(center, scale(along, reach)), other.a, other.b)
    if (hit.distance > item.d) continue
    const gap = Math.abs(reach) - other.thickness / 2 / Math.abs(turn) - item.w / 2
    if (Math.abs(gap) < 200) center = add(center, scale(along, Math.sign(reach) * gap))
  }
  return { ...item, ...center, rotation }
}

/** Separating axis test on two convex shapes, ignoring touches under 10 mm. */
function overlap(a: readonly Point[], b: readonly Point[]): boolean {
  return [a, b].every((shape) =>
    shape.every((p, i) => {
      const axis = normalOf(unit(p, shape[(i + 1) % shape.length]!))
      const [pa, pb] = [a.map((q) => dot(q, axis)), b.map((q) => dot(q, axis))]
      return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) > 10
    }),
  )
}

/** The wall an item cuts into, if any. */
export function wallThrough(floor: Floor, item: PlacedItem): Wall | undefined {
  const shape = footprint(item)
  return floor.walls.find((wall) => {
    const reach = scale(normalOf(unit(wall.a, wall.b)), wall.thickness / 2)
    return wallLength(wall) > 0 && overlap(shape, [add(wall.a, reach), add(wall.b, reach), subtract(wall.b, reach), subtract(wall.a, reach)])
  })
}
