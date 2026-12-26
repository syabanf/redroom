import { fitDrawing, type LineDrawing } from './drawing'
import type { Point } from './geometry'

/** $INSUNITS code to millimetres. Files without units are read as millimetres. */
const UNIT_MM: Record<string, number> = { '1': 25.4, '2': 304.8, '4': 1, '5': 10, '6': 1000 }

/** Reads LINE, LWPOLYLINE and POLYLINE entities from an ASCII DXF. Blocks and arcs are skipped. */
export function parseDxf(text: string): LineDrawing {
  const raw = text.split(/\r?\n/)
  const pairs: [string, string][] = []
  for (let i = 0; i + 1 < raw.length; i += 2) pairs.push([raw[i]!.trim(), raw[i + 1]!.trim()])

  const unitsAt = pairs.findIndex(([, value]) => value === '$INSUNITS')
  const mm = UNIT_MM[pairs[unitsAt + 1]?.[1] ?? ''] ?? 1
  const start = pairs.findIndex(([code, value]) => code === '2' && value === 'ENTITIES')
  if (start < 0) throw new Error('This DXF file has no ENTITIES section. Save it again as ASCII DXF.')

  const segments: [Point, Point][] = []
  let points: Point[] = []
  let type = ''
  let closed = false
  const flush = () => {
    for (let i = 0; i + 1 < points.length; i++) segments.push([points[i]!, points[i + 1]!])
    if (closed && points.length > 2) segments.push([points.at(-1)!, points[0]!])
    points = []
    closed = false
  }
  let x = 0
  for (const [code, value] of pairs.slice(start + 1)) {
    if (code === '0') {
      // A POLYLINE keeps its points in the VERTEX entities that follow it.
      if (value === 'VERTEX' || (value === 'SEQEND' && type === 'VERTEX')) {
        type = 'VERTEX'
        continue
      }
      flush()
      if (value === 'ENDSEC') break
      type = value
    } else if (type === 'LINE' || type === 'LWPOLYLINE' || type === 'VERTEX') {
      if (code === '10' || (code === '11' && type === 'LINE')) x = Number(value)
      if (code === '20' || (code === '21' && type === 'LINE')) points.push({ x: x * mm, y: -Number(value) * mm })
      if (code === '70' && type === 'LWPOLYLINE') closed = (Number(value) & 1) === 1
    } else if (type === 'POLYLINE' && code === '70') closed = (Number(value) & 1) === 1
  }
  flush()
  if (segments.length === 0) throw new Error('This DXF file has no lines or polylines.')
  return fitDrawing(segments)
}
