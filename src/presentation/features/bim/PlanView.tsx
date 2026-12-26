import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { blocksOf } from '@/domain/blocks'
import type { BimModel } from '@/domain/bim'
import type { Catalog } from '@/domain/catalog'
import type { Floor } from '@/domain/design'
import { interiorPoint } from '@/domain/geometry'
import { layerOfItem, type LayerId } from '@/domain/layers'
import { analyzeFloor } from '@/domain/rooms'
import { BlockSymbol, ItemSymbol, MepLayer, OpeningSymbol } from '../studio/planSymbols'
import { Bubble, Sheet } from './Sheet'

/** How far grid lines run past the building. */
const PAST = 1200
/** Section marks sit inside the grid tags, so the two never cover each other. */
const INSET = 600

/** One level from above, with grid lines and the two section lines. */
export function PlanView({ floor, model, catalog, hidden, selected, cut, onPick, onOpenSection }: { floor: Floor; model: BimModel; catalog: Catalog; hidden: readonly LayerId[]; selected: ReadonlySet<string>; cut: { a: number; b: number }; onPick: (id: string | null) => void; onOpenSection: (id: 'a' | 'b') => void }) {
  const { bounds, grids, elements } = model
  const shows = (layer: LayerId) => !hidden.includes(layer)
  const [left, right, top, bottom] = [bounds.minX - PAST, bounds.maxX + PAST, bounds.minY - PAST, bounds.maxY + PAST]
  const pad = Math.max(700, (bounds.width + bounds.height) * 0.06)
  const pickRun = (runId: string) => onPick(elements.find((e) => e.sourceId === runId && e.category === 'pipe')?.id ?? null)
  const part = (id: string, body: ReactNode) => <g key={id} className="cursor-pointer" onClick={() => onPick(id)}>{body}</g>
  const run = elements.find((e) => e.category === 'pipe' && selected.has(e.id))
  return (
    <Sheet box={{ x: left - pad, y: top - pad, width: right - left + 2 * pad, height: bottom - top + 2 * pad }} label={`Plan ${floor.name}`} onPickNothing={() => onPick(null)}>
      {(zoom) => (
        <>
          {shows('grid') && (
            <g className="stroke-subtle" strokeDasharray="14 4 3 4">
              {grids.x.map((g) => <line key={g.tag} x1={g.at} y1={top} x2={g.at} y2={bottom} className="[vector-effect:non-scaling-stroke]" />)}
              {grids.y.map((g) => <line key={g.tag} x1={left} y1={g.at} x2={right} y2={g.at} className="[vector-effect:non-scaling-stroke]" />)}
            </g>
          )}
          {shows('blocks') && blocksOf(floor).filter((b) => b.height > 0).map((b) => part(b.id, <BlockSymbol block={b} selected={selected.has(b.id)} />))}
          {floor.items.filter((i) => shows(layerOfItem(i))).toSorted((a, b) => a.elevation - b.elevation).map((item) => part(item.id, <ItemSymbol item={item} selected={selected.has(item.id)} shape={catalog.assets.find((a) => a.id === item.assetId)?.shape ?? 'custom'} />))}
          {shows('walls') && floor.walls.map((w) => part(w.id, <line x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} strokeWidth={w.thickness} strokeLinecap="square" className={selected.has(w.id) ? 'stroke-accent' : 'stroke-fg'} />))}
          {shows('openings') && floor.openings.map((o) => {
            const wall = floor.walls.find((w) => w.id === o.wallId)
            return wall && part(o.id, <OpeningSymbol opening={o} wall={wall} selected={selected.has(o.id)} />)
          })}
          {/* Point symbols shrink when the whole floor is in view, so they leave the plan readable. */}
          <MepLayer floor={floor} zoom={Math.min(zoom, 6 + zoom * 0.35)} hidden={hidden} selected={run?.sourceId ?? [...selected][0]} onPressPoint={(_, id) => onPick(id)} onPressRun={(_, r) => pickRun(r.id)} />
          {shows('labels') && analyzeFloor(floor).rooms.map((room) => {
            const at = interiorPoint(room.outline, room.holes)
            return part(room.settings.id, (
              <text textAnchor="middle" transform={`translate(${at.x} ${at.y}) scale(${zoom})`} className={cn('stroke-card stroke-[3px] text-[11px] font-semibold [paint-order:stroke]', selected.has(room.settings.id) ? 'fill-accent-text' : 'fill-fg')}>
                {room.settings.name}<tspan x="0" dy="13" className="text-[10px] font-medium tabular">{elements.find((e) => e.id === room.settings.id)?.mark}</tspan>
              </text>
            ))
          })}
          {([['a', left + INSET, cut.a, right - INSET, cut.a], ['b', cut.b, top + INSET, cut.b, bottom - INSET]] as const).map(([id, x1, y1, x2, y2]) => (
            <g key={id} role="button" tabIndex={0} aria-label={`Open section ${id.toUpperCase()}-${id.toUpperCase()}`} className="cursor-pointer" onClick={() => onOpenSection(id)} onKeyDown={(e) => e.key === 'Enter' && onOpenSection(id)}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} className="[vector-effect:non-scaling-stroke]" />
              <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={1.5} strokeDasharray="18 5 4 5" className="stroke-accent [vector-effect:non-scaling-stroke]" />
              {[[x1, y1], [x2, y2]].map(([x, y], i) => (
                // The arrow points the way the section looks: up for A, left for B.
                <g key={i} transform={`translate(${x} ${y}) scale(${zoom})`}>
                  <path d={id === 'a' ? 'M-11 0L0 -17L11 0Z' : 'M0 -11L-17 0L0 11Z'} className="fill-accent" />
                  <circle r={9} className="fill-accent" />
                  <text textAnchor="middle" dy="0.36em" className="fill-white text-[10px] font-bold">{id.toUpperCase()}</text>
                </g>
              ))}
            </g>
          ))}
          {shows('grid') && (
            <>
              {grids.x.map((g) => <Bubble key={g.tag} x={g.at} y={top - 11 * zoom} zoom={zoom}>{g.tag}</Bubble>)}
              {grids.y.map((g) => <Bubble key={g.tag} x={left - 11 * zoom} y={g.at} zoom={zoom}>{g.tag}</Bubble>)}
            </>
          )}
        </>
      )}
    </Sheet>
  )
}
