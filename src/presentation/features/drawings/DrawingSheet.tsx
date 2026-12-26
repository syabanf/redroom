import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { date, number } from '@/lib/format'
import { blocksOf } from '@/domain/blocks'
import { floorBounds, OPENING_LABEL, type Floor } from '@/domain/design'
import type { Catalog } from '@/domain/catalog'
import { clearSize } from '@/domain/dimensions'
import { interiorPoint } from '@/domain/geometry'
import { circuitsOf, mepOf, mepQuantities, supplyFor, tagOf } from '@/domain/mep'
import { FIXTURE_KINDS, FIXTURES, MEP_GROUPS, SYSTEM_LABEL, SYSTEMS } from '@/domain/mepCatalog'
import { rendersOf, type CompanySettings, type Project, type Render, type Version } from '@/domain/project'
import { analyzeFloor } from '@/domain/rooms'
import { useFileUrl } from '../../hooks/useFileUrl'
import { SYSTEM_COLOR } from '../../ui/systemColor'
import { svgPath } from '../../ui/svgPath'
import { SHEETS, type SheetKind } from './sheets'
import { BlockSymbol, DimensionLines, ItemSymbol, MepLayer, OpeningSymbol } from '../studio/planSymbols'

/** A3 landscape, in mm of paper. */
const PAPER = { width: 420, height: 297, margin: 8, side: 96 }
const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500]
/** Drawing units per millimetre of paper: 10 px text prints 2.8 mm tall. */
const UNIT = 0.28

/** The first standard scale at which the floor and its dimension lines fit the paper. */
function scaleFor(floor: Floor) {
  const { width, height } = floorBounds(floor)
  const room = { width: PAPER.width - PAPER.side - 3 * PAPER.margin - 46, height: PAPER.height - 2 * PAPER.margin - 46 }
  return SCALES.find((s) => width / s <= room.width && height / s <= room.height) ?? SCALES.at(-1)!
}

/** One row per distinct key, with how often it occurs or how much it adds up to. */
function tally<T>(list: readonly T[], keyOf: (item: T) => string, amount: (item: T) => number = () => 1): [T, number][] {
  const rows = new Map<string, [T, number]>()
  for (const item of list) rows.set(keyOf(item), [item, (rows.get(keyOf(item))?.[1] ?? 0) + amount(item)])
  return [...rows.values()]
}

function Table({ head, rows }: { head: readonly string[]; rows: readonly (readonly ReactNode[])[] }) {
  return (
    <table className="w-full text-left text-[2.6mm] leading-[3.6mm] tabular">
      <thead><tr>{head.map((h) => <th key={h} className="border-b-[0.3mm] border-black pb-[0.6mm] font-bold">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} className="border-b-[0.1mm] border-black/30 py-[0.5mm] pr-[1mm] align-top">{c}</td>)}</tr>)}</tbody>
    </table>
  )
}

function Picture({ render }: { render: Render }) {
  const url = useFileUrl(render.imageId)
  return (
    <figure className="flex min-h-0 flex-col justify-center gap-[1.5mm]">
      {url && <img src={url} alt={render.title} className="min-h-0 object-contain" />}
      <figcaption className="text-center text-[3mm] font-bold">{render.title}</figcaption>
    </figure>
  )
}

/** The last revisions, as the change table of a technical drawing. */
function RevisionTable({ project, version }: { project: Project; version: Version }) {
  const shown = project.revisions.filter((r) => !version.revision || r.number <= version.revision.number).slice(-4)
  if (shown.length === 0) return null
  return <Table head={['Rev', 'Date', 'Change']} rows={shown.map((r) => [r.number, date(r.createdAt), r.note || 'No notes'])} />
}

function Schedule({ kind, floor }: { kind: Exclude<SheetKind, 'render'>; floor: Floor }) {
  const { rooms } = analyzeFloor(floor)
  if (kind === 'plan') {
    return (
      <>
        <Table head={['Room', 'Net (mm)', 'm²']} rows={rooms.map((r) => {
          const { width, depth } = clearSize(r.inner)
          return [r.settings.name, `${number(Math.round(width))} × ${number(Math.round(depth))}`, number(Math.round(r.areaM2 * 100) / 100)]
        })} />
        <Table head={['Openings', 'W × H (mm)', 'Qty']} rows={tally(floor.openings, (o) => `${o.type}${o.width}x${o.height}`).map(([o, count]) => [OPENING_LABEL[o.type], `${number(o.width)} × ${number(o.height)}`, count])} />
      </>
    )
  }
  if (kind === 'furniture') {
    return <Table head={['Item', 'L × W × H (mm)', 'Qty']} rows={tally(floor.items, (i) => `${i.name}${i.w}x${i.d}x${i.h}`).map(([i, count]) => [i.name, `${number(i.w)} × ${number(i.d)} × ${number(i.h)}`, count])} />
  }
  const mep = mepOf(floor)
  const { systems } = MEP_GROUPS[kind]
  const circuits = kind === 'electrical' ? circuitsOf(mep) : []
  const supply = supplyFor(circuits.reduce((sum, c) => sum + c.watt, 0))
  return (
    <>
      <ul className="space-y-[0.8mm] text-[2.8mm]">{systems.map((s) => <li key={s} className="flex items-center gap-[1.5mm]"><span className="h-[0.8mm] w-[8mm]" style={{ background: SYSTEM_COLOR[s] }} />{SYSTEM_LABEL[s]}</li>)}</ul>
      <Table head={['Point', 'Code', 'Height (mm)', 'Qty']} rows={FIXTURE_KINDS.filter((k) => systems.some((s) => s in FIXTURES[k].ports)).flatMap((k) => {
        const mine = mep.points.filter((p) => p.kind === k)
        return mine.length ? [[FIXTURES[k].label, mine.length > 1 ? `${tagOf(mep, mine[0]!)} to ${mine.length}` : tagOf(mep, mine[0]!), [...new Set(mine.map((p) => number(p.height)))].join(', '), mine.length]] : []
      })} />
      {circuits.length > 0 && <Table head={['Circuit', 'Load', 'Cable', 'Breaker']} rows={[...circuits.map((c) => [`${c.system === 'light' ? 'L' : 'SO'}${c.number}`, `${number(c.watt)} W`, c.cable, c.breaker ? `${c.breaker} A` : 'Split the circuit']), ['PLN', supply ? `${number(supply)} VA` : 'Calculate separately', '', '']]} />}
      <Table head={['Material', 'Length']} rows={tally(mepQuantities(floor).filter((q) => q.unit === 'm' && systems.some((s) => q.key.startsWith(`mep:${s}:`))), (q) => q.key, (q) => q.qty).map(([q, length]) => [q.name, `${number(Math.round(length * 10) / 10)} m`])} />
    </>
  )
}

/** One drawing on A3 at a standard scale, with dimensions, schedules and a title block. */
export function DrawingSheet({ kind, floor, project, version, catalog, company, today }: { kind: SheetKind; floor: Floor; project: Project; version: Version; catalog: Catalog; company: CompanySettings; today: string }) {
  const scale = scaleFor(floor)
  const { center } = floorBounds(floor)
  const field = { width: PAPER.width - PAPER.side - 3 * PAPER.margin, height: PAPER.height - 2 * PAPER.margin }
  const zoom = scale * UNIT
  const mep = kind !== 'plan' && kind !== 'furniture' && kind !== 'render'
  const pictures = rendersOf(project, version).slice(0, 4)
  const { rooms } = analyzeFloor(floor)
  return (
    <article data-theme="light" className="flex bg-white text-black [--color-fg:#000] [--color-body:#222] [--color-muted:#555] [--color-subtle:#999] [--color-card:#fff] [--color-canvas:#fff]" style={{ width: '420mm', height: '297mm', padding: '8mm', gap: '8mm' }}>
      {kind === 'render' ? (
        <div className={cn('grid gap-[4mm] border-[0.4mm] border-black p-[4mm]', pictures.length > 1 && 'grid-cols-2', pictures.length > 2 && 'grid-rows-2')} style={{ width: `${field.width}mm`, height: `${field.height}mm` }}>
          {pictures.map((r) => <Picture key={r.id} render={r} />)}
        </div>
      ) : (
      <svg className="border-[0.4mm] border-black" style={{ width: `${field.width}mm`, height: `${field.height}mm` }} viewBox={`${center.x - (field.width * scale) / 2} ${center.y - (field.height * scale) / 2} ${field.width * scale} ${field.height * scale}`} role="img" aria-label={`${SHEETS[kind].label} ${floor.name}, scale 1 to ${scale}`}>
        {kind !== 'plan' && blocksOf(floor).map((b) => <g key={b.id} className={mep ? 'opacity-30' : undefined}><BlockSymbol block={b} color="#fff" selected={false} /></g>)}
        {kind !== 'plan' && floor.items.map((item) => <g key={item.id} className={mep ? 'opacity-30' : undefined}><ItemSymbol item={item} selected={false} shape={catalog.assets.find((a) => a.id === item.assetId)?.shape ?? 'custom'} /></g>)}
        {floor.walls.map((w) => <line key={w.id} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} strokeWidth={w.thickness} strokeLinecap="square" stroke={mep ? '#b9b9b9' : '#000'} />)}
        {floor.openings.map((o) => {
          const wall = floor.walls.find((w) => w.id === o.wallId)
          return wall && <OpeningSymbol key={o.id} opening={o} wall={wall} selected={false} />
        })}
        {rooms.map((room) => {
          const at = interiorPoint(room.outline, room.holes)
          const { width, depth } = clearSize(room.inner)
          return (
            <g key={room.settings.id} transform={`translate(${at.x} ${at.y}) scale(${zoom})`}>
              <text textAnchor="middle" className="fill-fg stroke-canvas stroke-[3px] text-[11px] font-bold [paint-order:stroke]">{room.settings.name}</text>
              {kind === 'plan' && <text textAnchor="middle" y={12} className="fill-body stroke-canvas stroke-[3px] text-[9px] tabular [paint-order:stroke]">{number(Math.round(width))} × {number(Math.round(depth))}</text>}
              {kind === 'plan' && <text textAnchor="middle" y={23} className="fill-body stroke-canvas stroke-[3px] text-[9px] tabular [paint-order:stroke]">{number(Math.round(room.areaM2 * 100) / 100)} m²</text>}
            </g>
          )
        })}
        {mep && <MepLayer floor={floor} zoom={zoom} hidden={SYSTEMS.filter((s) => !MEP_GROUPS[kind].systems.includes(s))} />}
        <DimensionLines floor={floor} zoom={zoom} />
        <path d={svgPath([{ x: 0, y: -14 }, { x: 5, y: 6 }, { x: 0, y: 2 }, { x: -5, y: 6 }])} transform={`translate(${center.x + (field.width * scale) / 2 - 12 * scale} ${center.y - (field.height * scale) / 2 + 14 * scale}) scale(${zoom})`} />
      </svg>
      )}
      <div className="flex flex-col gap-[4mm] overflow-hidden" style={{ width: `${PAPER.side}mm` }}>
        <div className="min-h-0 flex-1 space-y-[4mm] overflow-hidden">{kind !== 'render' && <Schedule kind={kind} floor={floor} />}</div>
        <RevisionTable project={project} version={version} />
        <dl className="grid grid-cols-2 border-[0.4mm] border-black text-[2.8mm] *:border-[0.1mm] *:border-black/40 *:p-[1.5mm] [&_dd]:font-bold [&_dt]:text-[2.2mm]">
          <div className="col-span-2"><dt>{company.address}</dt><dd className="text-[4mm]">{company.name}</dd></div>
          <div className="col-span-2"><dt>Project</dt><dd>{project.name}</dd></div>
          <div><dt>Client</dt><dd>{project.client}</dd></div>
          <div><dt>Location</dt><dd>{project.location || 'Not filled in'}</dd></div>
          <div className="col-span-2"><dt>Drawing</dt><dd>{SHEETS[kind].label}{kind !== 'render' && `, ${floor.name}`}</dd></div>
          <div><dt>Scale</dt><dd>{kind === 'render' ? 'Not to scale' : `1 : ${scale} (A3)`}</dd></div>
          <div><dt>Number</dt><dd className="text-[4mm]">{SHEETS[kind].code}</dd></div>
          <div><dt>Revision</dt><dd>{version.revision ? version.revision.number : 'Not locked'}</dd></div>
          <div><dt>Date</dt><dd>{date(version.revision?.createdAt ?? today)}</dd></div>
          <div className="col-span-2"><dt>Drawn by</dt><dd>{company.designer}</dd></div>
        </dl>
        <p className="text-[2.2mm]">Sizes in millimeters. Check on site before work starts.</p>
      </div>
    </article>
  )
}
