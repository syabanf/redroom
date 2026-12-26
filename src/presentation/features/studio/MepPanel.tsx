import { useState } from 'react'
import { Eye, EyeOff, Plug, Route, Sofa, Trash2, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/cn'
import { newId } from '@/lib/id'
import { number, plural } from '@/lib/format'
import { contains } from '@/domain/geometry'
import { withLayers } from '@/domain/layers'
import { autoRoute, circuitsOf, isElectrical, mepOf, networkOf, pointsFromItems, roomNeeds, supplyFor, systemsOf, tagOf, type Mep } from '@/domain/mep'
import { FIXTURE_KINDS, FIXTURES, MEP_GROUPS, SYSTEM_LABEL, SYSTEMS, type MepGroup } from '@/domain/mepCatalog'
import { useToast } from '../../ui/useToast'
import { Button } from '../../ui/Button'
import { NumberField } from '../../ui/Labeled'
import { SYSTEM_COLOR } from '../../ui/systemColor'
import { Tabs } from '../../ui/Tabs'
import { useStudio } from './useStudio'

const HEAD = 'text-xs font-semibold tracking-wide text-muted uppercase'

/** Panel schedule: which breaker feeds which outlets and lamps. */
function CircuitTable({ mep }: { mep: Mep }) {
  const circuits = circuitsOf(mep)
  const watt = circuits.reduce((sum, c) => sum + c.watt, 0)
  const supply = supplyFor(watt)
  if (circuits.length === 0) return <p className="text-sm text-muted">No circuits yet. Connect electrical points to the panel.</p>
  return (
    <table className="w-full text-left text-xs tabular">
      <thead className="text-muted"><tr><th className="py-1 font-medium">Circuit</th><th className="font-medium">Points</th><th className="text-right font-medium">Load</th><th className="text-right font-medium">Breaker</th></tr></thead>
      <tbody>
        {circuits.map((c) => (
          <tr key={c.system + c.number} className="border-t border-line align-top">
            <td className="py-1.5 font-semibold" style={{ color: SYSTEM_COLOR[c.system] }}>{c.system === 'light' ? 'L' : 'SO'}{c.number}</td>
            <td className="py-1.5 pr-2">{c.points.map((p) => tagOf(mep, p)).join(', ') || 'Empty'}<span className="block text-muted">{c.cable}</span></td>
            <td className="py-1.5 text-right">{number(c.watt)} W</td>
            <td className={cn('py-1.5 text-right font-semibold', !c.breaker && 'text-danger')}>{c.breaker ? `${c.breaker} A` : 'Split the circuit'}</td>
          </tr>
        ))}
      </tbody>
      <tfoot><tr className="border-t border-line-strong font-semibold"><td colSpan={2} className="py-1.5">Suggested PLN supply</td><td colSpan={2} className="text-right">{supply ? `${number(supply)} VA` : 'Over 53,000 VA'}</td></tr></tfoot>
    </table>
  )
}

export function MepPanel() {
  const { floor, analysis, catalog, hidden, setHidden, reveal, pipe, setPipe, tool, setTool, setPanel, editMep, select } = useStudio()
  const toast = useToast()
  const [group, setGroup] = useState<MepGroup>('plumbing')
  const mep = mepOf(floor)
  const { systems } = MEP_GROUPS[group]
  const networks = systems.map((system) => ({ system, network: networkOf(mep, system) }))
  const open = networks.flatMap(({ system, network }) => network.open.map((point) => ({ point, system })))
  const heavy = networks.flatMap(({ network }) => network.edges).filter((e) => e.overloaded)
  const needs = roomNeeds(analysis.rooms, mep, (room, p) => contains(room.outline, p))
  /** On a phone the panel covers the plan, so it steps aside once a tool is picked. */
  const draw = (next: 'fixture' | 'pipe') => {
    setTool(next)
    if (matchMedia('(max-width: 767px)').matches) setPanel(null)
  }
  const route = () => {
    try {
      let next = mep
      let done = 0
      for (const { system, network } of networks) {
        if (network.open.every((p) => FIXTURES[p.kind].source?.includes(system))) continue
        next = autoRoute({ ...floor, mep: next }, system, () => newId('run'))
        done++
      }
      if (done === 0) return toast({ title: 'Every point is already connected' })
      reveal(...systems)
      editMep('Lines drawn automatically', () => next)
      toast({ title: 'Lines drawn', description: 'Move points or delete lines that do not fit the site.' })
    } catch (error) {
      toast({ tone: 'danger', title: 'Lines could not be drawn', description: error instanceof Error ? error.message : undefined })
    }
  }

  return (
    <div className="-mx-1 min-h-0 flex-1 space-y-5 overflow-y-auto p-1">
      <Tabs className="flex-wrap" label="MEP discipline" value={group} onChange={(g) => {
        setGroup(g)
        setPipe({ system: MEP_GROUPS[g].systems[0]! })
        setTool('select')
      }} options={(Object.keys(MEP_GROUPS) as MepGroup[]).map((value) => ({ value, label: MEP_GROUPS[value].label }))} />

      <section className="space-y-2">
        <h3 className={HEAD}>Points</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {FIXTURE_KINDS.filter((k) => FIXTURES[k].group === group).map((kind) => (
            <button key={kind} type="button" aria-pressed={tool === 'fixture' && pipe.kind === kind} onClick={() => {
              setPipe({ kind })
              reveal(...systemsOf(kind))
              draw('fixture')
            }} className={cn('min-h-11 cursor-pointer rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold', tool === 'fixture' && pipe.kind === kind ? 'bg-invert text-on-invert' : 'bg-raised hover:bg-control')}>
              {FIXTURES[kind].label}<span className="block font-normal opacity-70">{FIXTURES[kind].source ? 'Source' : FIXTURES[kind].tag}</span>
            </button>
          ))}
        </div>
        {(group === 'plumbing' || group === 'electrical') && (
          <Button size="sm" className="w-full" onClick={() => {
            const found = pointsFromItems(floor, (id) => catalog.assets.find((a) => a.id === id)?.shape, () => newId('point')).filter((p) => FIXTURES[p.kind].group === group)
            if (found.length === 0) return toast({ title: 'No new points', description: 'Every fixture, lamp and fridge on the plan already has a point, or none is placed yet.' })
            reveal(...systems)
            editMep(`${plural(found.length, 'point')} from furniture`, (m) => ({ ...m, points: [...m.points, ...found] }))
          }}><Sofa aria-hidden className="size-3.5" />Take from furniture</Button>
        )}
      </section>

      <section className="space-y-2">
        <h3 className={HEAD}>Lines</h3>
        <ul className="space-y-1">
          {systems.map((system) => (
            <li key={system} className="flex items-center gap-1">
              <button type="button" aria-pressed={tool === 'pipe' && pipe.system === system} onClick={() => {
                setPipe({ system })
                reveal(system)
                draw('pipe')
              }} className={cn('flex min-h-11 flex-1 cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium', tool === 'pipe' && pipe.system === system ? 'bg-invert text-on-invert' : 'bg-raised hover:bg-control')}>
                <span aria-hidden className="h-1 w-5 rounded-full" style={{ background: SYSTEM_COLOR[system] }} />{SYSTEM_LABEL[system]}
              </button>
              <Button size="icon-sm" variant="ghost" aria-label={`${hidden.includes(system) ? 'Show' : 'Hide'} ${SYSTEM_LABEL[system]}`} onClick={() => setHidden(withLayers(hidden, [system], hidden.includes(system)))}>{hidden.includes(system) ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}</Button>
            </li>
          ))}
        </ul>
        {systems.some(isElectrical) && <NumberField compact label="Circuit for new lines" min={1} max={42} value={pipe.circuit} onCommit={(circuit) => setPipe({ circuit: Math.round(circuit) })} />}
        <Button size="sm" variant="accent" className="w-full" disabled={mep.points.length === 0} onClick={route}><Route aria-hidden className="size-3.5" />Connect automatically</Button>
        {mep.runs.some((r) => systems.includes(r.system)) && <Button size="sm" variant="ghost" className="w-full" onClick={() => editMep(`${MEP_GROUPS[group].label} lines deleted`, (m) => ({ ...m, runs: m.runs.filter((r) => !systems.includes(r.system)) }))}><Trash2 aria-hidden className="size-3.5" />Delete all lines for {MEP_GROUPS[group].label.toLowerCase()}</Button>}
      </section>

      {(open.length > 0 || heavy.length > 0) && (
        <section className="space-y-1.5 rounded-2xl bg-warning-soft p-3 text-sm text-warning">
          <h3 className="flex items-center gap-2 font-semibold"><TriangleAlert aria-hidden className="size-4" />Needs checking</h3>
          {open.length > 0 && <p className="text-xs">{plural(open.length, 'loose connection')}:</p>}
          <div className="flex flex-wrap gap-1">
            {open.slice(0, 12).map(({ point, system }) => <button key={point.id + system} type="button" title={SYSTEM_LABEL[system]} onClick={() => select({ type: 'fixture', id: point.id })} className="min-h-7 cursor-pointer rounded-full bg-card px-2 text-xs font-semibold text-fg">{tagOf(mep, point)}</button>)}
          </div>
          {heavy.length > 0 && <button type="button" className="cursor-pointer text-left text-xs underline" onClick={() => select({ type: 'run', id: heavy[0]!.run.id })}>{plural(heavy.length, 'line')} over the capacity of its size</button>}
        </section>
      )}

      {group === 'electrical' && <section className="space-y-2"><h3 className={HEAD}><Plug aria-hidden className="mr-1 inline size-3.5" />Panel schedule</h3><CircuitTable mep={mep} /></section>}

      {(group === 'electrical' || group === 'hvac') && needs.length > 0 && (
        <section className="space-y-2">
          <h3 className={HEAD}>{group === 'hvac' ? 'AC needed' : '12 W lamps needed'}</h3>
          <ul className="space-y-1 text-sm tabular">
            {needs.map((r) => {
              const [have, want, unit] = group === 'hvac' ? [r.pk, r.pkNeeded, 'HP'] as const : [r.lamps, r.lampsNeeded, 'point'] as const
              return <li key={r.room.settings.id} className="flex justify-between gap-2"><span className="truncate">{r.room.settings.name}</span><span className={cn('shrink-0 font-semibold', have >= want ? 'text-success' : 'text-muted')}>{number(have)} of {number(want)} {unit}</span></li>
            })}
          </ul>
          <p className="text-xs text-muted">{group === 'hvac' ? 'Based on 500 BTU/h per m².' : 'Based on about 150 lux.'}</p>
        </section>
      )}
      <p className="text-xs text-muted">Pipe, cable and breaker sizes are first estimates from the load. An MEP engineer still has to check these {SYSTEMS.length} systems before installation.</p>
    </div>
  )
}
