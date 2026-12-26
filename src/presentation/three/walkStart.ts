import type { Floor } from '@/domain/design'
import { distance, lerp, type Point } from '@/domain/geometry'
import { analyzeFloor } from '@/domain/rooms'

/** The room with the most floor, and a view line through it, for the first step of a walkthrough. */
export function walkStart(floor: Floor): { at: Point; look: Point } {
  const { rooms } = analyzeFloor(floor)
  const room = rooms.toSorted((a, b) => b.areaM2 - a.areaM2)[0]
  if (!room) return { at: { x: 0, y: 0 }, look: { x: 1000, y: 0 } }
  const center = room.settings.anchor
  const far = room.inner.toSorted((a, b) => distance(b, center) - distance(a, center))[0]!
  return { at: lerp(far, center, 0.35), look: center }
}
