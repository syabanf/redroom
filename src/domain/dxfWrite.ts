import type { Floor } from './design'
import { blocksOf, ringsOf } from './blocks'
import { add, interiorPoint, normalOf, scale, subtract, unit, type Point } from './geometry'
import { mepOf, networkOf, tagOf } from './mep'
import { SYSTEMS, type System } from './mepCatalog'
import { analyzeFloor } from './rooms'

/** AutoCAD colour index per layer. */
const LAYERS: Record<string, number> = {
  'A-WALL': 7, 'A-DOOR': 3, 'A-GLAZ': 4, 'A-FURN': 8, 'A-MODEL': 30, 'A-ANNO': 2,
  'P-COLD': 5, 'P-HOT': 1, 'P-WASTE': 34, 'E-LIGHT': 40, 'E-POWER': 6, 'M-AC': 3, 'F-SPKL': 11, 'X-POINT': 7,
}
const SYSTEM_LAYER: Record<System, string> = { cold: 'P-COLD', hot: 'P-HOT', waste: 'P-WASTE', light: 'E-LIGHT', power: 'E-POWER', ac: 'M-AC', fire: 'F-SPKL' }

/** One floor as an ASCII DXF in millimetres, with a layer per trade, for AutoCAD and similar programs. */
export function writeDxf(floor: Floor): string {
  const out: (string | number)[] = [0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC']
  out.push(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, Object.keys(LAYERS).length)
  for (const [name, color] of Object.entries(LAYERS)) out.push(0, 'LAYER', 2, name, 70, 0, 62, color, 6, 'CONTINUOUS')
  out.push(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES')

  // Plan y runs down, DXF y runs up.
  const line = (layer: string, a: Point, b: Point) => out.push(0, 'LINE', 8, layer, 10, a.x, 20, -a.y, 11, b.x, 21, -b.y)
  const box = (layer: string, corners: readonly Point[]) => corners.forEach((c, i) => line(layer, c, corners[(i + 1) % corners.length]!))
  const text = (layer: string, at: Point, height: number, value: string) => out.push(0, 'TEXT', 8, layer, 10, at.x, 20, -at.y, 40, height, 1, value.replace(/[\r\n]+/g, ' ').replace(/²/g, '2').replace(/×/g, 'x'))
  const band = (a: Point, b: Point, thickness: number) => {
    const off = scale(normalOf(unit(a, b)), thickness / 2)
    return [add(a, off), add(b, off), subtract(b, off), subtract(a, off)]
  }

  for (const wall of floor.walls) box('A-WALL', band(wall.a, wall.b, wall.thickness))
  for (const o of floor.openings) {
    const wall = floor.walls.find((w) => w.id === o.wallId)
    if (!wall) continue
    const d = unit(wall.a, wall.b)
    const from = add(wall.a, scale(d, o.at - o.width / 2))
    const to = add(wall.a, scale(d, o.at + o.width / 2))
    box(o.type === 'door' ? 'A-DOOR' : 'A-GLAZ', band(from, to, wall.thickness))
    if (o.type === 'door') line('A-DOOR', from, add(from, scale(normalOf(d), o.width)))
  }
  for (const item of floor.items) {
    const turn = (item.rotation * Math.PI) / 180
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    box('A-FURN', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const [x, y] = [(i! * item.w) / 2, (j! * item.d) / 2]
      return { x: item.x + x * c - y * s, y: item.y + x * s + y * c }
    }))
  }
  for (const block of blocksOf(floor)) for (const ring of ringsOf(block)) box('A-MODEL', ring)
  for (const room of analyzeFloor(floor).rooms) {
    const at = interiorPoint(room.outline, room.holes)
    text('A-ANNO', at, 150, room.settings.name)
    text('A-ANNO', { x: at.x, y: at.y + 220 }, 110, `${room.areaM2.toFixed(2)} m2`)
  }
  const mep = mepOf(floor)
  for (const system of SYSTEMS) {
    for (const edge of networkOf(mep, system).edges) {
      line(SYSTEM_LAYER[system], edge.a, edge.b)
      text(SYSTEM_LAYER[system], { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 - 40 }, 80, edge.size.name)
    }
  }
  for (const p of mep.points) {
    out.push(0, 'CIRCLE', 8, 'X-POINT', 10, p.x, 20, -p.y, 40, 90)
    text('X-POINT', { x: p.x + 120, y: p.y - 60 }, 90, tagOf(mep, p))
  }
  out.push(0, 'ENDSEC', 0, 'EOF')
  return out.join('\r\n') + '\r\n'
}
