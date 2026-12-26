import type { PointerEvent } from 'react'
import { cn } from '@/lib/cn'
import { meters, number } from '@/lib/format'
import { ringsOf, type Block } from '@/domain/blocks'
import type { Floor, Opening, PlacedItem, Wall } from '@/domain/design'
import { dimensionChains, type Side } from '@/domain/dimensions'
import { add, distance, lerp, normalOf, scale, subtract, unit, type Point } from '@/domain/geometry'
import type { LayerId } from '@/domain/layers'
import { networkOf, mepOf, tagOf, systemsOf, portOf, type Mep, type MepRun } from '@/domain/mep'
import { FIXTURES, SYSTEMS } from '@/domain/mepCatalog'
import { svgPath } from '../../ui/svgPath'
import { SYSTEM_COLOR } from '../../ui/systemColor'

export function ItemSymbol({ item, shape, selected }: { item: PlacedItem; shape: string; selected: boolean }) {
  const { w, d } = item
  const round = ['round-table', 'stool', 'pendant', 'floor-lamp', 'downlight', 'plant'].includes(shape)
  const line = selected ? 'stroke-accent' : 'stroke-muted'
  const body = cn('[vector-effect:non-scaling-stroke]', line, item.elevation > 1200 ? 'fill-none [stroke-dasharray:4_3]' : 'fill-card/90')
  return (
    <g transform={`translate(${item.x} ${item.y}) rotate(${item.rotation})`} strokeWidth={selected ? 2 : 1.2}>
      {round ? <ellipse rx={w / 2} ry={d / 2} className={body} /> : <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={Math.min(40, w / 8)} className={body} />}
      {(shape === 'sofa' || shape === 'armchair') && <path d={`M${-w / 2 + 160} ${d / 2}V${-d / 2 + 220}H${w / 2 - 160}V${d / 2}`} className={cn('fill-none [vector-effect:non-scaling-stroke]', line)} />}
      {(shape === 'chair' || shape === 'office-chair') && <path d={`M${-w / 2} ${-d / 2 + 90}H${w / 2}`} className={cn('[vector-effect:non-scaling-stroke]', line)} />}
      {shape === 'bed' && <path d={`M${-w / 2} ${-d / 2 + 620}H${w / 2}M${-w / 2 + 90} ${-d / 2 + 150}H${w / 2 - 90}V${-d / 2 + 500}H${-w / 2 + 90}Z`} className={cn('fill-none [vector-effect:non-scaling-stroke]', line)} />}
      {(item.cabinet || shape === 'cabinet' || shape === 'shelf' || shape === 'fridge') && <path d={`M${-w / 2} ${-d / 2}L${w / 2} ${d / 2}M${-w / 2} ${d / 2}L${w / 2} ${-d / 2}`} className={cn('opacity-40 [vector-effect:non-scaling-stroke]', line)} />}
      {(shape === 'toilet' || shape === 'basin' || shape === 'bathtub') && <ellipse cy={d * 0.08} rx={w * 0.34} ry={d * 0.32} className={cn('fill-none [vector-effect:non-scaling-stroke]', line)} />}
      {selected && <path d={`M-70 ${d / 2 + 60}H70L0 ${d / 2 + 150}Z`} className="fill-accent" />}
    </g>
  )
}

/** A modeled shape seen from above. Dashed when it hangs overhead. */
export function BlockSymbol({ block, color, selected }: { block: Block; color?: string; selected: boolean }) {
  const path = ringsOf(block).map((r) => `M${r.map((p) => `${p.x} ${p.y}`).join('L')}Z`).join('')
  return <path d={path} fillRule="evenodd" fill={color ?? block.color} fillOpacity={block.bottom > 1200 ? 0 : 0.55} strokeWidth={selected ? 2 : 1.2} className={cn('[vector-effect:non-scaling-stroke]', selected ? 'stroke-accent' : 'stroke-muted', block.bottom > 1200 && '[stroke-dasharray:4_3]')} />
}

export function OpeningSymbol({ opening, wall, selected }: { opening: Opening; wall: Wall; selected: boolean }) {
  const d = unit(wall.a, wall.b)
  const n = normalOf(d)
  const p = add(wall.a, scale(d, opening.at - opening.width / 2))
  const q = add(wall.a, scale(d, opening.at + opening.width / 2))
  const off = scale(n, wall.thickness / 2)
  const line = cn('fill-none [vector-effect:non-scaling-stroke]', selected ? 'stroke-accent' : opening.kind === 'new' ? 'stroke-info' : 'stroke-body')
  const leaf = add(p, scale(n, opening.width))
  return (
    <g strokeWidth={selected ? 2.5 : 1.4}>
      <path d={svgPath([add(p, off), add(q, off), subtract(q, off), subtract(p, off)])} className={cn('fill-card [vector-effect:non-scaling-stroke]', selected ? 'stroke-accent' : 'stroke-body')} />
      {opening.type === 'window' && <path d={`M${p.x} ${p.y}L${q.x} ${q.y}`} className={line} />}
      {opening.type === 'door' && opening.width < 1300 && <path d={`M${p.x} ${p.y}L${leaf.x} ${leaf.y}A${opening.width} ${opening.width} 0 0 1 ${q.x} ${q.y}`} className={line} />}
    </g>
  )
}

/** A length label that keeps its size on screen and never reads upside down. */
export function LengthLabel({ a, b, zoom, offset = 0, strong = false }: { a: Point; b: Point; zoom: number; offset?: number; strong?: boolean }) {
  const mid = add(lerp(a, b, 0.5), scale(normalOf(unit(a, b)), offset))
  let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  if (angle > 90 || angle <= -90) angle += 180
  return (
    <g transform={`translate(${mid.x} ${mid.y}) rotate(${angle}) scale(${zoom})`} className="pointer-events-none">
      {strong && <rect x={-32} y={-11} width={64} height={22} rx={11} className="fill-invert" />}
      <text textAnchor="middle" dy="0.35em" className={cn('text-[11px] font-semibold tabular', strong ? 'fill-on-invert' : 'fill-muted')}>{meters(distance(a, b))}</text>
    </g>
  )
}


const TURN: Record<Side, (along: number, across: number) => Point> = {
  top: (x, y) => ({ x, y }), bottom: (x, y) => ({ x, y }), left: (y, x) => ({ x, y }), right: (y, x) => ({ x, y }),
}

/** Dimension lines around the building in millimetres, with a slash at every tick. `zoom` is mm per drawing unit. */
export function DimensionLines({ floor, zoom }: { floor: Floor; zoom: number }) {
  return (
    <g className="pointer-events-none">
      {dimensionChains(floor).flatMap(({ side, edge, levels }) => levels.map((level, i) => {
        const away = side === 'top' || side === 'left' ? -1 : 1
        const at = edge + away * (22 + i * 20) * zoom
        const place = TURN[side]
        const upright = side === 'left' || side === 'right'
        const [first, last] = [place(level[0]!, at), place(level.at(-1)!, at)]
        return (
          <g key={`${side}-${i}`} className="stroke-muted" strokeWidth={1}>
            <line x1={first.x} y1={first.y} x2={last.x} y2={last.y} className="[vector-effect:non-scaling-stroke]" />
            {level.map((v) => {
              const p = place(v, at)
              const foot = place(v, edge + away * 6 * zoom)
              return (
                <g key={v}>
                  <line x1={foot.x} y1={foot.y} x2={p.x} y2={p.y} className="opacity-40 [vector-effect:non-scaling-stroke]" />
                  <line x1={p.x - 4 * zoom} y1={p.y + 4 * zoom} x2={p.x + 4 * zoom} y2={p.y - 4 * zoom} className="stroke-fg [vector-effect:non-scaling-stroke]" strokeWidth={1.5} />
                </g>
              )
            })}
            {level.slice(1).map((v, k) => {
              const size = v - level[k]!
              const text = number(Math.round(size))
              // A label wider than its stretch would run into the next one.
              if (size / zoom < text.length * 6 + 4) return null
              const mid = place((v + level[k]!) / 2, at - 4 * zoom)
              return <text key={v} transform={`translate(${mid.x} ${mid.y}) rotate(${upright ? -90 : 0}) scale(${zoom})`} textAnchor="middle" className="fill-fg stroke-none text-[10px] font-medium tabular">{text}</text>
            })}
          </g>
        )
      }))}
    </g>
  )
}

/** Pipes, cables and connection points of the visible systems. */
export function MepLayer({ floor, zoom, hidden, selected, onPressPoint, onPressRun }: {
  floor: Floor
  zoom: number
  hidden: readonly LayerId[]
  selected?: string
  onPressPoint?: (e: PointerEvent, id: string) => void
  onPressRun?: (e: PointerEvent, run: MepRun) => void
}) {
  const mep: Mep = mepOf(floor)
  const shown = SYSTEMS.filter((s) => !hidden.includes(s))
  const networks = new Map(shown.map((s) => [s, networkOf(mep, s)]))
  return (
    <>
      {shown.map((system) => (
        <g key={system} stroke={SYSTEM_COLOR[system]} fill={SYSTEM_COLOR[system]}>
          {networks.get(system)!.edges.map((e, i) => {
            const long = distance(e.a, e.b) / zoom > 56
            const mid = lerp(e.a, e.b, 0.5)
            const active = selected === e.run.id
            return (
              <g key={i} className={onPressRun ? 'cursor-pointer' : 'pointer-events-none'} onPointerDown={onPressRun && ((ev) => onPressRun(ev, e.run))}>
                <line x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y} stroke="transparent" strokeWidth={12} className="[vector-effect:non-scaling-stroke]" />
                <line x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y} strokeWidth={active ? 5 : system === 'waste' ? 3.5 : 2.2} strokeLinecap="round" strokeDasharray={system === 'light' ? '7 4' : system === 'waste' ? '12 4' : undefined} className="[vector-effect:non-scaling-stroke]" />
                {e.overloaded && <circle cx={mid.x} cy={mid.y} r={9 * zoom} className="fill-none stroke-warning [vector-effect:non-scaling-stroke]" strokeWidth={3} />}
                {long && <text transform={`translate(${mid.x} ${mid.y}) scale(${zoom})`} textAnchor="middle" dy="0.35em" className="stroke-canvas stroke-[4px] text-[10px] font-semibold tabular [paint-order:stroke]">{e.size.name}</text>}
              </g>
            )
          })}
        </g>
      ))}
      {mep.points.map((p) => {
        const systems = systemsOf(p.kind).filter((s) => networks.has(s))
        if (systems.length === 0) return null
        const loose = systems.some((s) => networks.get(s)!.open.includes(p))
        const active = selected === p.id
        const half = 11 * zoom
        const { group, label } = FIXTURES[p.kind]
        return (
          <g key={p.id} className={onPressPoint ? 'cursor-move' : 'pointer-events-none'} onPointerDown={onPressPoint && ((e) => onPressPoint(e, p.id))}>
            <title>{`${tagOf(mep, p)} ${label}${loose ? ', not connected' : ''}`}</title>
            {group === 'electrical' || group === 'fire'
              ? <circle cx={p.x} cy={p.y} r={half} className={cn('fill-card [vector-effect:non-scaling-stroke]', active ? 'stroke-accent' : loose ? 'stroke-warning' : 'stroke-fg')} strokeWidth={active ? 3 : 1.5} />
              : <rect x={p.x - half * 1.5} y={p.y - half} width={half * 3} height={half * 2} rx={3 * zoom} className={cn('fill-card [vector-effect:non-scaling-stroke]', active ? 'stroke-accent' : loose ? 'stroke-warning' : 'stroke-fg')} strokeWidth={active ? 3 : 1.5} />}
            {systems.map((s) => {
              const port = portOf(p, s)
              return <circle key={s} cx={port.x} cy={port.y} r={3.5 * zoom} fill={SYSTEM_COLOR[s]} />
            })}
            <text transform={`translate(${p.x} ${p.y - half - 5 * zoom}) scale(${zoom})`} textAnchor="middle" className="fill-fg stroke-canvas stroke-[3px] text-[10px] font-semibold [paint-order:stroke]">{tagOf(mep, p)}</text>
          </g>
        )
      })}
    </>
  )
}
