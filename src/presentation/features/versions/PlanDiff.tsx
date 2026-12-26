import { cn } from '@/lib/cn'
import { blocksOf } from '@/domain/blocks'
import type { Catalog } from '@/domain/catalog'
import { floorBounds, type Floor } from '@/domain/design'
import type { ChangeKind } from '@/domain/designDiff'
import { distance, interiorPoint, lerp } from '@/domain/geometry'
import { layerOfItem, type LayerId } from '@/domain/layers'
import { mepOf, systemsOf } from '@/domain/mep'
import { analyzeFloor } from '@/domain/rooms'
import { BlockSymbol, ItemSymbol, MepLayer, OpeningSymbol } from '../studio/planSymbols'

const STROKE: Record<ChangeKind, string> = { added: 'stroke-series-5', removed: 'stroke-danger', changed: 'stroke-warning' }
const FILL: Record<ChangeKind, string> = { added: 'fill-series-5/25', removed: 'fill-danger/25', changed: 'fill-warning/25' }

/** One floor of one version, with the parts that differ from the other version coloured. */
export function PlanDiff({ floor, frame, catalog, marks, hidden, label }: { floor: Floor; frame: ReturnType<typeof floorBounds>; catalog: Catalog; marks: ReadonlyMap<string, ChangeKind>; hidden: readonly LayerId[]; label: string }) {
  const pad = 700
  const [width, height] = [frame.width + 2 * pad, frame.height + 2 * pad]
  const zoom = Math.max(width, height) / 620
  const ring = 'fill-none stroke-[5px] opacity-70 [vector-effect:non-scaling-stroke]'
  const mep = mepOf(floor)
  const shows = (layer: LayerId) => !hidden.includes(layer)
  return (
    <svg role="img" aria-label={label} viewBox={`${frame.center.x - width / 2} ${frame.center.y - height / 2} ${width} ${height}`} className="aspect-4/3 w-full rounded-2xl bg-raised">
      {shows('blocks') && blocksOf(floor).map((b) => {
        const mark = marks.get(b.id)
        return (
          <g key={b.id}>
            <BlockSymbol block={b} selected={false} />
            {mark && <polygon points={b.outline.map((p) => `${p.x},${p.y}`).join(' ')} className={cn('stroke-2 [vector-effect:non-scaling-stroke]', STROKE[mark], FILL[mark])} />}
          </g>
        )
      })}
      {floor.items.filter((i) => shows(layerOfItem(i))).map((item) => {
        const mark = marks.get(item.id)
        return (
          <g key={item.id}>
            <ItemSymbol item={item} selected={false} shape={catalog.assets.find((a) => a.id === item.assetId)?.shape ?? 'custom'} />
            {mark && <rect x={-item.w / 2} y={-item.d / 2} width={item.w} height={item.d} transform={`translate(${item.x} ${item.y}) rotate(${item.rotation})`} className={cn('stroke-2 [vector-effect:non-scaling-stroke]', STROKE[mark], FILL[mark])} />}
          </g>
        )
      })}
      {shows('walls') && floor.walls.map((w) => <line key={w.id} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} strokeWidth={w.thickness} strokeLinecap="square" className={STROKE[marks.get(w.id)!] ?? 'stroke-subtle'} />)}
      {shows('openings') && floor.openings.map((o) => {
        const wall = floor.walls.find((w) => w.id === o.wallId)
        if (!wall) return null
        const at = lerp(wall.a, wall.b, o.at / distance(wall.a, wall.b))
        const mark = marks.get(o.id)
        return (
          <g key={o.id}>
            <OpeningSymbol opening={o} wall={wall} selected={false} />
            {mark && <circle cx={at.x} cy={at.y} r={o.width / 2} className={cn(ring, STROKE[mark])} />}
          </g>
        )
      })}
      {mep.runs.filter((r) => marks.has(r.id) && shows(r.system)).map((r) => <polyline key={r.id} points={r.points.map((p) => `${p.x},${p.y}`).join(' ')} className={cn('fill-none stroke-[9px] opacity-35 [vector-effect:non-scaling-stroke]', STROKE[marks.get(r.id)!])} />)}
      {mep.points.length + mep.runs.length > 0 && <MepLayer floor={floor} zoom={zoom} hidden={hidden} />}
      {mep.points.filter((p) => marks.has(p.id) && systemsOf(p.kind).some(shows)).map((p) => <circle key={p.id} cx={p.x} cy={p.y} r={zoom * 16} className={cn(ring, STROKE[marks.get(p.id)!])} />)}
      {shows('labels') && analyzeFloor(floor).rooms.map((room) => {
        const at = interiorPoint(room.outline, room.holes)
        const mark = marks.get(room.settings.id)
        return <text key={room.settings.id} textAnchor="middle" transform={`translate(${at.x} ${at.y}) scale(${zoom})`} className={cn('stroke-canvas stroke-[3px] text-[11px] font-semibold [paint-order:stroke]', mark ? 'fill-warning' : 'fill-fg')}>{room.settings.name}</text>
      })}
    </svg>
  )
}
