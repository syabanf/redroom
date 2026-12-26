import { Trash2, TriangleAlert } from 'lucide-react'
import { meters, number } from '@/lib/format'
import { distance } from '@/domain/geometry'
import { isElectrical, mepOf, movePoint, networkOf, ratingOf, systemsOf, tagOf, wattOf, type MepPoint, type MepRun } from '@/domain/mep'
import { DEMAND_UNIT, FIXTURES, SIZES, SYSTEM_LABEL } from '@/domain/mepCatalog'
import { Button } from '../../ui/Button'
import { Select } from '../../ui/Field'
import { Labeled, NumberField } from '../../ui/Labeled'
import { SYSTEM_COLOR } from '../../ui/systemColor'
import { useStudio } from './useStudio'

export function FixtureInspector({ point }: { point: MepPoint }) {
  const { floor, editMep, removeSelection } = useStudio()
  const mep = mepOf(floor)
  const { label, rating } = FIXTURES[point.kind]
  const patch = (text: string, change: Partial<MepPoint>) => editMep(text, (m) => ({ ...m, points: m.points.map((p) => (p.id === point.id ? { ...p, ...change } : p)) }))
  const move = (to: Partial<MepPoint>) => editMep('MEP point moved', (m) => movePoint(m, point.id, { x: to.x ?? point.x, y: to.y ?? point.y }))
  return (
    <>
      <p className="font-semibold">{tagOf(mep, point)}, {label}</p>
      <ul className="space-y-1.5 rounded-2xl bg-raised p-3 text-sm">
        {systemsOf(point.kind).map((system) => {
          const ok = networkOf(mep, system).connected.has(point.id)
          return <li key={system} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full" style={{ background: SYSTEM_COLOR[system] }} />{SYSTEM_LABEL[system]}<span className={ok ? 'ml-auto text-success' : 'ml-auto text-warning'}>{ok ? 'Connected' : 'Not connected'}</span></li>
        })}
        {rating?.unit === 'HP' && <li className="text-muted">Electrical load {number(wattOf(point))} W</li>}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <NumberField compact label="X position" unit="mm" step={10} value={point.x} onCommit={(x) => move({ x })} />
        <NumberField compact label="Y position" unit="mm" step={10} value={point.y} onCommit={(y) => move({ y })} />
        <NumberField compact label="Height above floor" unit="mm" min={0} max={floor.height} step={50} value={point.height} onCommit={(height) => patch('Point height changed', { height })} />
        {rating && <NumberField compact label={rating.unit === 'HP' ? 'Capacity' : 'Power'} unit={rating.unit} min={rating.unit === 'HP' ? 0.5 : 0} max={rating.unit === 'HP' ? 5 : 6000} step={rating.unit === 'HP' ? 0.5 : 10} value={ratingOf(point)} onCommit={(value) => patch('Point power changed', { rating: value })} />}
      </div>
      <Button variant="danger" onClick={removeSelection}><Trash2 aria-hidden className="size-4" />Delete point</Button>
    </>
  )
}

export function RunInspector({ run }: { run: MepRun }) {
  const { floor, editMep, removeSelection } = useStudio()
  const edges = networkOf(mepOf(floor), run.system).edges.filter((e) => e.run.id === run.id)
  const heaviest = edges.toSorted((a, b) => b.demand - a.demand)[0]
  const patch = (text: string, change: Partial<MepRun>) => editMep(text, (m) => ({ ...m, runs: m.runs.map((r) => (r.id === run.id ? { ...r, ...change } : r)) }))
  return (
    <>
      <p className="flex items-center gap-2 font-semibold"><span aria-hidden className="h-1 w-6 rounded-full" style={{ background: SYSTEM_COLOR[run.system] }} />{SYSTEM_LABEL[run.system]}</p>
      <dl className="space-y-1.5 rounded-2xl bg-raised p-3 text-sm tabular">
        <div className="flex justify-between"><dt className="text-muted">Horizontal length</dt><dd className="font-medium">{meters(edges.reduce((sum, e) => sum + distance(e.a, e.b), 0))}</dd></div>
        {heaviest && <div className="flex justify-between"><dt className="text-muted">Largest load</dt><dd className="font-medium">{number(heaviest.demand)} {DEMAND_UNIT[run.system]}</dd></div>}
        {heaviest && <div className="flex justify-between"><dt className="text-muted">Size in use</dt><dd className="font-medium">{[...new Set(edges.map((e) => e.size.name))].join(', ')}</dd></div>}
      </dl>
      {edges.some((e) => e.overloaded) && <p role="alert" className="flex gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning"><TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{isElectrical(run.system) ? 'The load is over the limit of this cable. Move some points to another circuit.' : 'The load is over the limit of this size. Choose a larger size or Automatic.'}</p>}
      <Labeled label="Size">
        <Select className="w-full" value={run.size ?? ''} onChange={(e) => patch('Line size changed', { size: e.target.value || null })} options={[{ value: '', label: 'Automatic from load' }, ...SIZES[run.system].map((s) => ({ value: s.name, label: `${s.name}, up to ${number(s.max)} ${DEMAND_UNIT[run.system]}` }))]} />
      </Labeled>
      <div className="grid grid-cols-2 gap-2">
        <NumberField compact label="Height above floor" unit="mm" min={0} max={floor.height} step={50} value={run.height} onCommit={(height) => patch('Line height changed', { height })} />
        {isElectrical(run.system) && <NumberField compact label="Circuit" min={1} max={42} value={run.circuit} onCommit={(circuit) => patch('Line circuit changed', { circuit: Math.round(circuit) })} />}
      </div>
      <Button variant="danger" onClick={removeSelection}><Trash2 aria-hidden className="size-4" />Delete line</Button>
    </>
  )
}
