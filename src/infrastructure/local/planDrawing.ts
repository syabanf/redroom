import { floorBounds, wallLength, type Floor } from '@/domain/design'
import { add, lerp, normalOf, scale, unit, type Point } from '@/domain/geometry'

const PAD = 1400
/** Pixels per millimetre of the drawing. */
const DENSITY = 0.1

/** Draws a floor as an architect's plan: solid walls, door swings and outer dimensions. Used for the sample drawing. */
export function drawPlan(floor: Floor): { image: Blob; origin: Point; width: number; height: number; mmPerPx: number } {
  const box = floorBounds(floor)
  const [w, h] = [box.width + 2 * PAD, box.height + 2 * PAD]
  const [width, height] = [Math.round(w * DENSITY), Math.round(h * DENSITY)]
  const shapes: string[] = []
  const line = (x1: number, y1: number, x2: number, y2: number, stroke: number, color = '#111') =>
    shapes.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${stroke}"/>`)

  for (const wall of floor.walls) {
    const d = unit(wall.a, wall.b)
    const length = wallLength(wall)
    const openings = floor.openings.filter((o) => o.wallId === wall.id).sort((a, b) => a.at - b.at)
    let from = -wall.thickness / 2
    const solid = (to: number) => {
      const [p, q] = [add(wall.a, scale(d, from)), add(wall.a, scale(d, to))]
      line(p.x, p.y, q.x, q.y, wall.thickness)
    }
    for (const o of openings) {
      solid(o.at - o.width / 2)
      from = o.at + o.width / 2
      const [p, q] = [lerp(wall.a, wall.b, (o.at - o.width / 2) / length), lerp(wall.a, wall.b, from / length)]
      if (o.type === 'window') line(p.x, p.y, q.x, q.y, 25, '#888')
      else {
        const leaf = add(p, scale(normalOf(d), o.width))
        line(p.x, p.y, leaf.x, leaf.y, 20, '#888')
        shapes.push(`<path d="M${leaf.x} ${leaf.y}A${o.width} ${o.width} 0 0 1 ${q.x} ${q.y}" fill="none" stroke="#999" stroke-width="12"/>`)
      }
    }
    solid(length + wall.thickness / 2)
  }
  for (const room of floor.rooms) shapes.push(`<text x="${room.anchor.x}" y="${room.anchor.y}" font-size="230" text-anchor="middle" fill="#777">${room.name}</text>`)

  const top = box.minY - 750
  line(box.minX, top, box.maxX, top, 12, '#999')
  for (const x of [box.minX, box.maxX]) line(x, top - 130, x, top + 130, 12, '#999')
  shapes.push(`<text x="${box.center.x}" y="${top - 110}" font-size="280" text-anchor="middle" fill="#444">${Math.round(box.width)}</text>`)
  const left = box.minX - 700
  line(left, box.minY, left, box.maxY, 12, '#999')
  for (const y of [box.minY, box.maxY]) line(left - 130, y, left + 130, y, 12, '#999')
  shapes.push(`<text transform="translate(${left - 110} ${box.center.y}) rotate(-90)" font-size="280" text-anchor="middle" fill="#444">${Math.round(box.height)}</text>`)

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box.minX - PAD} ${box.minY - PAD} ${w} ${h}" font-family="Arial, sans-serif"><rect x="${box.minX - PAD}" y="${box.minY - PAD}" width="${w}" height="${h}" fill="#fff"/>${shapes.join('')}</svg>`
  return { image: new Blob([svg], { type: 'image/svg+xml' }), origin: { x: box.minX - PAD, y: box.minY - PAD }, width, height, mmPerPx: 1 / DENSITY }
}
