import { useMemo, useState } from 'react'
import { Copy, Plus, ScanSearch, Search, Sparkles, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import { newId } from '@/lib/id'
import { number, rupiah, rupiahShort, squareMeters, plural } from '@/lib/format'
import { CABINET_DEFAULT } from '@/domain/cabinet'
import { CATEGORY_LABEL, searchAssets, type AssetCategory } from '@/domain/catalog'
import { centrePlan, duplicateFloor, emptyFloor, OPENING_DEFAULT, withWalls, type PlanImage } from '@/domain/design'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { AssetPicture, CabinetPicture } from '../../three/AssetPicture'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Input, Select } from '../../ui/Field'
import { NumberField } from '../../ui/Labeled'
import { EmptyState } from '../../ui/States'
import { FurnitureGenerator } from '../generator/FurnitureGenerator'
import { PlanDrop } from '../projects/PlanDrop'
import { CabinetForm } from './CabinetForm'
import { SaveTemplate } from './SaveTemplate'
import { ASSET_DRAG, useStudio } from './useStudio'

export function CatalogPanel() {
  const { catalog, addAsset } = useStudio()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<AssetCategory | 'all'>('all')
  const found = useMemo(() => searchAssets(catalog.assets, query, category), [catalog, query, category])
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Input className="shrink-0" aria-label="Search furniture" placeholder="Search name or supplier" icon={<Search aria-hidden className="size-4" />} value={query} onChange={(e) => setQuery(e.target.value)} />
      <Select aria-label="Category" className="w-full" value={category} onChange={(e) => setCategory(e.target.value as AssetCategory | 'all')} options={[{ value: 'all', label: 'All categories' }, ...Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }))]} />
      {found.length === 0 ? (
        <EmptyState title="No matches" action={<Button size="sm" onClick={() => {
          setQuery('')
          setCategory('all')
        }}>Clear filters</Button>} />
      ) : (
        <ul className="-mx-1 grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto p-1">
          {found.map((asset) => (
            <li key={asset.id}>
              <button
                type="button"
                draggable
                title={`Add ${asset.name}`}
                onDragStart={(e) => {
                  e.dataTransfer.setData(ASSET_DRAG, asset.id)
                  e.dataTransfer.effectAllowed = 'copy'
                }}
                onClick={() => addAsset(asset)}
                className="group w-full cursor-grab rounded-2xl bg-raised p-2 text-left transition-colors hover:bg-control active:cursor-grabbing"
              >
                <AssetPicture asset={asset} className="mx-auto block aspect-square w-full max-w-28" />
                <span className="mt-1 line-clamp-2 min-h-8 text-xs leading-4 font-medium">{asset.name}</span>
                <span className="mt-0.5 block text-xs text-muted tabular">{rupiahShort(asset.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">Drag onto the plan or click to add. <Link to="/catalog" className="font-semibold text-accent-text hover:underline">Manage catalog</Link></p>
    </div>
  )
}

export function CabinetPanel() {
  const { catalog, project, addCabinet } = useStudio()
  const [generating, setGenerating] = useState(false)
  const [template, setTemplate] = useState(() => catalog.cabinets[0] ?? { id: '', name: 'Custom furniture', spec: CABINET_DEFAULT.base })
  return (
    <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto p-1">
      <Button variant="accent" className="w-full" onClick={() => setGenerating(true)}><Sparkles aria-hidden className="size-4" />Create from a style</Button>
      {generating && <FurnitureGenerator catalog={catalog} initialStyle={project.style} pickLabel="Place in room" onClose={() => setGenerating(false)} onPick={(t) => {
        setGenerating(false)
        addCabinet(t.name, t.spec)
      }} />}
      <div className="grid grid-cols-2 gap-2">
        {catalog.cabinets.map((t) => (
          <button key={t.id} type="button" aria-pressed={template.id === t.id} onClick={() => setTemplate(t)} className={cn('min-h-11 cursor-pointer rounded-xl p-2 text-left text-xs font-semibold', template.id === t.id ? 'bg-invert text-on-invert' : 'bg-raised hover:bg-control')}>
            <CabinetPicture spec={t.spec} finish={catalog.materials.find((m) => m.id === t.spec.finishId)} className="mx-auto mb-1 block size-16" />
            {t.name}
          </button>
        ))}
      </div>
      <CabinetForm spec={template.spec} catalog={catalog} onChange={(spec) => setTemplate({ ...template, spec })} action={(problem) => (
        <>
          <Button variant="accent" className="w-full" disabled={problem} onClick={() => addCabinet(template.name, template.spec)}><Plus aria-hidden className="size-4" />Place in room</Button>
          <SaveTemplate key={template.id} name={template.name} spec={template.spec} disabled={problem} />
        </>
      )} />
    </div>
  )
}

export function RoomsPanel() {
  const { analysis, floor, selection, select, setTool } = useStudio()
  if (analysis.rooms.length === 0) {
    return <EmptyState title="No rooms yet" action={<Button size="sm" variant="accent" onClick={() => setTool('wall')}>Draw walls</Button>}>Rooms appear by themselves once walls close an area.</EmptyState>
  }
  return (
    <div className="-mx-1 min-h-0 flex-1 overflow-y-auto p-1">
      <p className="mb-2 text-xs text-muted">Choose a room to set its floor, wall and ceiling materials.</p>
      <ul className="space-y-1">
        {analysis.rooms.map((room) => {
          const { id, name, floorId, wallId, ceilingId } = room.settings
          const missing = [floorId, wallId, ceilingId].filter((v) => !v).length
          return (
            <li key={id}>
              <button type="button" aria-pressed={selection?.id === id} onClick={() => select({ type: 'room', id })} className={cn('flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left', selection?.id === id ? 'bg-invert text-on-invert' : 'hover:bg-raised')}>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{name}</span>
                  <span className="block text-xs opacity-70">{missing ? `${plural(missing, 'material')} not chosen` : 'Materials complete'}</span>
                </span>
                <span className="text-sm font-semibold tabular">{squareMeters(room.areaM2)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 flex justify-between border-t border-line px-3 pt-3 text-sm font-semibold"><span>Total {floor.name}</span><span className="tabular">{squareMeters(analysis.rooms.reduce((sum, r) => sum + r.areaM2, 0))}</span></p>
    </div>
  )
}

function Detect() {
  const { floor, detection, setDetection, commit, setTool, setView } = useStudio()
  const { plans } = useServices()
  const act = useAction()
  if (!floor.plan) return null
  if (!detection) {
    return (
      <Button singleFlight className="w-full" disabled={!floor.plan.calibrated} onClick={async () => {
        const result = await act(async () => {
          const found = await plans.detect(floor.plan!)
          if (found.walls.length === 0) throw new Error('No straight walls found. Draw them with the Wall tool.')
          return found
        })
        if (!result) return
        setTool('select')
        setView('2d')
        setDetection(result.value)
      }}><ScanSearch aria-hidden className="size-4" />Read walls from plan</Button>
    )
  }
  return (
    <div className="space-y-3 rounded-2xl bg-success-soft p-3">
      <p className="text-sm text-body"><strong className="text-fg">{plural(detection.walls.length, 'wall')} and {plural(detection.openings.length, 'opening')} proposed.</strong> Click a green wall on the plan to drop a wrong one, then apply.</p>
      {floor.walls.length > 0 && <p className="text-xs text-warning">This proposal replaces {plural(floor.walls.length, 'wall')} already on this floor.</p>}
      <div className="flex gap-2">
        <Button size="sm" variant="accent" disabled={detection.walls.length === 0} onClick={() => {
          commit('Walls from the plan applied', (f) => {
            const walls = detection.walls.map((w) => ({ ...w, id: newId('wall'), kind: 'existing' as const }))
            const openings = detection.openings.map(({ wall, type, at, width }) => ({ id: newId('opening'), wallId: walls[wall]!.id, type, at, ...OPENING_DEFAULT[type], width, kind: 'existing' as const }))
            return withWalls({ ...f, openings }, walls)
          })
          setDetection(null)
        }}>Apply</Button>
        <Button size="sm" variant="ghost" onClick={() => setDetection(null)}>Cancel</Button>
      </div>
    </div>
  )
}

export function PlanPanel() {
  const studio = useStudio()
  const { floor, design, commit, replace, openFloor, setTool } = studio
  const { plan } = floor
  const [removing, setRemoving] = useState(false)
  const setPlan = (plan: PlanImage | null) => commit(plan ? 'Plan placed' : 'Plan removed', (f) => ({ ...f, plan }))
  const setOpacity = (opacity: number) => studio.preview({ ...floor, plan: floor.plan && { ...floor.plan, opacity, visible: opacity > 0 } })
  /** One sweep of the slider is one undo step. */
  const keepOpacity = () => {
    if (design.floors.some((f) => f.id === floor.id && f.plan !== plan)) commit('Plan display changed', (f) => ({ ...f, plan }))
  }
  const addFloor = (copy: boolean) => {
    const name = `Floor ${design.floors.length + 1}`
    const next = copy ? duplicateFloor(floor, name) : emptyFloor(name)
    replace(`${name} added`, { floors: [...design.floors, next] })
    openFloor(next.id)
  }
  return (
    <div className="-mx-1 min-h-0 flex-1 space-y-5 overflow-y-auto p-1">
      <section className="space-y-3">
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Plan {floor.name}</h3>
        {plan ? (
          <>
            <Button variant={plan.calibrated ? 'soft' : 'accent'} className="w-full" onClick={() => setTool('calibrate')}>{plan.calibrated ? 'Calibrate scale again' : 'Calibrate scale'}</Button>
            {plan.calibrated ? <p className="text-xs text-muted tabular">Scale {number(plan.mmPerPx)} mm per pixel</p> : <p className="rounded-xl bg-warning-soft p-3 text-xs text-warning">The scale is still a guess. Calibrate it so areas and the estimate are right.</p>}
            <Detect />
            <label className="block text-xs font-semibold text-body">
              Plan opacity
              <input type="range" min={0} max={1} step={0.05} value={plan.visible ? plan.opacity : 0} onChange={(e) => setOpacity(Number(e.target.value))} onPointerUp={keepOpacity} onKeyUp={keepOpacity} onBlur={keepOpacity} className="mt-2 w-full accent-accent" />
            </label>
            <Button size="sm" variant="ghost" onClick={() => setPlan(null)}><Trash2 aria-hidden className="size-3.5" />Remove plan</Button>
          </>
        ) : (
          <PlanDrop compact onPlan={(p) => {
            setPlan(centrePlan(p, floor, design.floors))
            studio.setView('2d')
          }} />
        )}
      </section>
      <section className="space-y-3 border-t border-line pt-5">
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Floors</h3>
        <ul className="space-y-1">
          {design.floors.map((f) => (
            <li key={f.id}>
              <button type="button" aria-pressed={f.id === floor.id} onClick={() => openFloor(f.id)} className={cn('flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl px-3 text-sm font-medium', f.id === floor.id ? 'bg-invert text-on-invert' : 'hover:bg-raised')}>
                {f.name}<span className="text-xs opacity-70">{plural(f.items.length, 'object')}</span>
              </button>
            </li>
          ))}
        </ul>
        <NumberField compact label="Ceiling height" unit="mm" min={2000} max={8000} step={50} value={floor.height} onCommit={(height) => commit('Ceiling height changed', (f) => ({ ...f, height }))} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => addFloor(false)}><Plus aria-hidden className="size-3.5" />Empty floor</Button>
          <Button size="sm" disabled={floor.walls.length === 0} onClick={() => addFloor(true)}><Copy aria-hidden className="size-3.5" />Copy walls</Button>
          {design.floors.length > 1 && <Button size="sm" variant="ghost" onClick={() => setRemoving(true)}><Trash2 aria-hidden className="size-3.5" />Delete</Button>}
        </div>
      </section>
      {removing && (
        <Dialog title={`Delete ${floor.name}?`} description={`${plural(floor.walls.length, 'wall')} and ${plural(floor.items.length, 'object')} on this floor go with it. Undo brings them back.`} onClose={() => setRemoving(false)}>
          <Button variant="danger" onClick={() => {
            const rest = design.floors.filter((f) => f.id !== floor.id)
            replace(`${floor.name} deleted`, { floors: rest })
            openFloor(rest[0]!.id)
            setRemoving(false)
          }}>Delete floor</Button>
        </Dialog>
      )}
      <p className="text-xs text-muted">Total estimate {rupiah(studio.budget.total)}</p>
    </div>
  )
}
