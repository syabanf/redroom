import { cn } from '@/lib/cn'
import type { BimElement, BimModel } from '@/domain/bim'
import { SECTION_LABEL, sectionOf, type CutPlane, type Rect, type SectionId } from '@/domain/section'
import { SYSTEM_COLOR } from '../../ui/systemColor'
import { Bubble, Sheet } from './Sheet'

const HAIR = '[vector-effect:non-scaling-stroke]'
/** Height above the ground level in metres, as drawings write it. */
const elevation = (mm: number) => `${mm > 0 ? '+' : mm < 0 ? '-' : '±'}${(Math.abs(mm) / 1000).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** A section or elevation computed from the model: black where the plane cuts, lines for what lies behind. */
export function SectionView({ id, plane, model, elements, grid, selected, onPick }: { id: SectionId; plane: CutPlane; model: BimModel; elements: readonly BimElement[]; grid: boolean; selected: ReadonlySet<string>; onPick: (id: string | null) => void }) {
  const alongX = plane.right.x !== 0
  const sign = plane.right.x + plane.right.y
  const { bounds, levels, top } = model
  const ends = (alongX ? [bounds.minX, bounds.maxX] : [bounds.minY, bounds.maxY]).map((v) => v * sign)
  const [from, to] = [Math.min(...ends), Math.max(...ends)]
  const heads = [...levels.map((l) => ({ name: l.name, z: l.elevation })), { name: 'Top of wall', z: top }]
  const parts = sectionOf(elements.filter((e) => e.category !== 'space'), plane)
  const rect = (r: Rect, key: string, className: string) => <rect key={key} x={r.from} y={-r.top} width={r.to - r.from} height={r.top - r.bottom} className={className} />
  return (
    <Sheet box={{ x: from - 1500, y: -top - 1700, width: (to - from) * 1.25 + 4500, height: top + 2800 }} label={SECTION_LABEL[id]} onPickNothing={() => onPick(null)}>
      {(zoom) => (
        <>
          {parts.map(({ element: e, beyond, lines }) => {
            const active = selected.has(e.id)
            const outline = beyond.length > 0 && { from: Math.min(...beyond.map((r) => r.from)), to: Math.max(...beyond.map((r) => r.to)), bottom: Math.min(...beyond.map((r) => r.bottom)), top: Math.max(...beyond.map((r) => r.top)) }
            return (
              <g key={e.id} className="cursor-pointer" onClick={() => onPick(e.id)}>
                <title>{`${e.mark} ${e.name}`}</title>
                {beyond.map((r, i) => rect(r, `${i}`, active ? 'fill-accent-soft' : e.category === 'window' ? 'fill-info-soft' : 'fill-card'))}
                {outline && rect(outline, 'outline', cn('fill-none', HAIR, active ? 'stroke-accent' : 'stroke-muted'))}
                {lines.map((l, i) => <line key={i} x1={l.from.x} y1={-l.from.y} x2={l.to.x} y2={-l.to.y} stroke={SYSTEM_COLOR[e.system!]} strokeWidth={Math.max(l.radius * 2, (active ? 5 : 2) * zoom)} strokeLinecap="round" />)}
              </g>
            )
          })}
          {parts.map(({ element: e, cut, ends: rounds }) => (cut.length + rounds.length > 0) && (
            <g key={e.id} className="cursor-pointer" onClick={() => onPick(e.id)}>
              {cut.map((r, i) => rect(r, `${i}`, cn(HAIR, selected.has(e.id) ? 'fill-accent stroke-accent' : e.category === 'wall' || e.category === 'slab' ? 'fill-fg stroke-fg' : 'fill-control stroke-fg')))}
              {rounds.map((r, i) => <circle key={i} cx={r.at.x} cy={-r.at.y} r={Math.max(r.radius, 3 * zoom)} fill={SYSTEM_COLOR[e.system!]} className={cn('stroke-card', HAIR)} />)}
            </g>
          ))}
          <line x1={from - 900} x2={to + 900} y1={0} y2={0} strokeWidth={2} className={cn('stroke-fg', HAIR)} />
          {heads.map((h) => (
            <g key={`${h.name}-${h.z}`} className="pointer-events-none">
              <line x1={from - 900} x2={to + 1100} y1={-h.z} y2={-h.z} strokeDasharray="10 5" className={cn('stroke-info', HAIR)} />
              <g transform={`translate(${to + 1100} ${-h.z}) scale(${zoom})`}>
                <path d="M0 0L-6 -9H6Z" className="fill-info" />
                <text x={10} y={-3} className="fill-fg text-[11px] font-semibold">{h.name}</text>
                <text x={10} y={10} className="fill-muted text-[10px] tabular">{elevation(h.z)}</text>
              </g>
            </g>
          ))}
          {grid && (alongX ? model.grids.x : model.grids.y).map((g) => (
            <g key={g.tag}>
              <line x1={g.at * sign} x2={g.at * sign} y1={300} y2={-top - 700} strokeDasharray="14 4 3 4" className={cn('pointer-events-none stroke-subtle', HAIR)} />
              <Bubble x={g.at * sign} y={-top - 700 - 11 * zoom} zoom={zoom}>{g.tag}</Bubble>
            </g>
          ))}
        </>
      )}
    </Sheet>
  )
}
