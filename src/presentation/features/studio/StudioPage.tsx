import { useEffect, useRef, useState } from 'react'
import { Aperture, AppWindow, Armchair, Box, Camera, ChevronLeft, CloudCheck, CloudOff, DoorOpen, Grid2x2, Layers, LoaderCircle, Map as PlanIcon, Moon, Workflow, MousePointer2, PencilLine, Redo2, Ruler, Save, Sun, Sunset, Undo2, Download, Eye, type LucideIcon } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { cn } from '@/lib/cn'
import { rupiah } from '@/lib/format'
import type { Catalog } from '@/domain/catalog'
import { detailOf, type Target } from '@/domain/detail'
import { emptyLayers } from '@/domain/layers'
import { groupBlocks } from '@/domain/blocks'
import type { Project } from '@/domain/project'
import { useIsOwner } from '../../hooks/useAccount'
import { useAction } from '../../hooks/useAction'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import type { FaceStyle } from '../../three/LineStyle'
import type { Modeling } from '../../three/Modeler'
import { Scene3D, type Daylight, type SceneApi } from '../../three/Scene3D'
import type { Cut } from '../../three/cut'
import type { ModelFile } from '../../three/writeModel'
import { DetailCard } from '../../three/DetailCard'
import { QualityButton } from '../../three/QualityPicker'
import { VrButton } from '../../three/VrButton'
import { WalkPad } from '../../three/WalkPad'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Dialog } from '../../ui/Dialog'
import { download, fileName } from '../../ui/download'
import { Input } from '../../ui/Field'
import { Labeled } from '../../ui/Labeled'
import { LayerList } from '../../ui/LayerList'
import { CardSkeleton, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { useToast } from '../../ui/useToast'
import { HelpButton } from '../guide/HelpButton'
import { BudgetBar } from './BudgetBar'
import { Inspector } from './Inspector'
import { CabinetPanel, CatalogPanel, PlanPanel, RoomsPanel } from './panels'
import { MepPanel } from './MepPanel'
import { MODEL_TOOLS } from './modelToolList'
import { MeasureBox, ModelToolbar } from './ModelTools'
import { PlanCanvas } from './PlanCanvas'
import { CutBar, Drop, ViewOptions } from './ViewOptions'
import { ASSET_DRAG, StudioContext, useStudio, useStudioState, type Panel, type Tool, type WallLook } from './useStudio'

const PANELS: { id: Exclude<Panel, null>; label: string; icon: LucideIcon; body: () => React.ReactNode }[] = [
  { id: 'plan', label: 'Floor plan', icon: PlanIcon, body: PlanPanel },
  { id: 'rooms', label: 'Rooms', icon: Grid2x2, body: RoomsPanel },
  { id: 'catalog', label: 'Furniture', icon: Armchair, body: CatalogPanel },
  { id: 'cabinet', label: 'Custom', icon: Box, body: CabinetPanel },
  { id: 'mep', label: 'MEP', icon: Workflow, body: MepPanel },
  { id: 'layers', label: 'Layers', icon: Layers, body: LayersPanel },
]
const TOOLS: { id: Tool; label: string; key: string; icon: LucideIcon }[] = [
  { id: 'select', label: 'Select', key: 'V', icon: MousePointer2 },
  { id: 'wall', label: 'Wall', key: 'W', icon: PencilLine },
  { id: 'door', label: 'Door', key: 'D', icon: DoorOpen },
  { id: 'window', label: 'Window', key: 'J', icon: AppWindow },
  { id: 'measure', label: 'Measure', key: 'M', icon: Ruler },
]
const WALL_LOOKS: { value: WallLook; label: string }[] = [
  { value: 'solid', label: 'Full' },
  { value: 'low', label: 'Cut' },
  { value: 'glass', label: 'Glass' },
]
const LIGHTS: { id: Daylight; label: string; icon: LucideIcon }[] = [
  { id: 'day', label: 'Day', icon: Sun },
  { id: 'evening', label: 'Evening', icon: Sunset },
  { id: 'night', label: 'Night', icon: Moon },
]

const FILES: { file: ModelFile; label: string; note: string }[] = [
  { file: 'glb', label: 'GLB', note: 'Blender, SketchUp and the web, with materials' },
  { file: 'obj', label: 'OBJ', note: '3ds Max, Rhino and SketchUp, shapes only' },
  { file: 'stl', label: 'STL', note: '3D print and CNC, in millimeters' },
]

function LayersPanel() {
  const { floor, hidden, setHidden } = useStudio()
  return <div className="-mx-1 min-h-0 flex-1 overflow-y-auto p-1"><LayerList hidden={hidden} onChange={setHidden} without={emptyLayers(floor)} /></div>
}

function RailButton({ label, icon: Icon, active, hint, count = 0, onClick }: { label: string; icon: LucideIcon; active: boolean; hint?: string; count?: number; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} title={hint ? `${label} (${hint})` : label} onClick={onClick} className={cn('relative flex h-13 w-15 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition-colors', active ? 'bg-accent text-white' : 'text-on-ink-muted hover:bg-white/10 hover:text-white')}>
      <Icon aria-hidden className="size-5" />
      {label}
      {count > 0 && <span aria-label={`${count} hidden`} className="absolute top-1 right-2 grid h-4 min-w-4 place-items-center rounded-full bg-white px-1 text-[10px] font-bold text-ink">{count}</span>}
    </button>
  )
}

function SaveRevision({ onClose }: { onClose: () => void }) {
  const { project, design, budget, flush } = useStudio()
  const { projects } = useServices()
  const act = useAction()
  const navigate = useNavigate()
  const [note, setNote] = useState('')
  return (
    <Dialog title={`Save revision ${project.revisions.length + 1}`} description={`Locks the design and the price of ${rupiah(budget.total)}. You can keep editing in the studio afterwards.`} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
        <Labeled label="Revision notes"><Input value={note} placeholder="Replace the kitchen floor, add downlights" onChange={(e) => setNote(e.target.value)} /></Labeled>
        <Button type="submit" variant="accent" singleFlight className="w-full" onClick={async () => {
          await flush()
          const result = await act(() => projects.saveRevision(project.id, design, note), { title: `Revision ${project.revisions.length + 1} saved`, description: 'Send it to the client from the project page.' })
          if (result) await navigate(`/projects/${project.id}`)
        }}>Save revision</Button>
      </form>
    </Dialog>
  )
}

function Viewport3D() {
  const studio = useStudio()
  const { view, floor, design, catalog, selection, project, mepMode, hidden, wallLook, setWallLook } = studio
  const act = useAction()
  const scene = useRef<SceneApi>(null)
  const [daylight, setDaylight] = useState<Daylight>('day')
  const [asked, setAsked] = useState<Target | null>(null)
  const [style, setStyle] = useState<FaceStyle>('shaded')
  const [parallel, setParallel] = useState(false)
  const [cut, setCut] = useState<Cut | null>(null)
  const toast = useToast()
  const viewer = useIsOwner() ? 'owner' : 'team'
  const detail = (target: Target) => detailOf(target, floor, catalog, studio.budget, viewer)
  const answer = view === 'walk' && asked && detail(asked)
  const saved = design.floors.find((f) => f.id === floor.id)!
  const modeling: Modeling = {
    tool: studio.modelTool,
    saved,
    ids: selection?.type === 'item' ? [selection.id] : studio.blockIds,
    copy: studio.copying,
    toggleCopy: () => studio.setCopying(!studio.copying),
    preview: studio.preview,
    commit: studio.commit,
    select: (ids) => {
      const [first, ...others] = ids
      if (first) studio.select({ type: saved.items.some((i) => i.id === first) ? 'item' : 'block', id: first }, others)
    },
    paint: studio.paint,
    erase: studio.erase,
    leave: () => studio.setModelTool('select'),
    fail: (title) => toast({ tone: 'danger', title }),
  }
  const name = fileName(project.code, project.name)
  return (
    <div
      className="absolute inset-0"
      onDragOver={(e) => e.dataTransfer.types.includes(ASSET_DRAG) && e.preventDefault()}
      onDrop={(e) => {
        const asset = catalog.assets.find((a) => a.id === e.dataTransfer.getData(ASSET_DRAG))
        const at = scene.current?.pick(e.clientX, e.clientY)
        if (asset && at) studio.addAsset(asset, at)
      }}
    >
      <Scene3D
        ref={scene}
        floors={design.floors}
        floor={floor}
        catalog={catalog}
        mode={view === 'walk' ? 'walk' : 'orbit'}
        daylight={daylight}
        hidden={hidden}
        wallLook={wallLook}
        selectedMep={selection?.type === 'fixture' || selection?.type === 'run' ? selection.id : null}
        onPickMep={(type, id) => {
          if (!mepMode) studio.setPanel('mep')
          studio.select({ type, id })
        }}
        selectedItem={selection?.type === 'item' ? selection.id : null}
        onPickItem={(id) => studio.select({ type: 'item', id })}
        onPickRoom={(id) => studio.select({ type: 'room', id })}
        onPickWall={(id) => studio.select({ type: 'wall', id })}
        onPickOpening={(id) => studio.select({ type: 'opening', id })}
        onPickNothing={() => studio.select(null)}
        inspect={{ detail, onPick: setAsked }}
        onDragItem={(id, at) => studio.preview(studio.dragItem(id, at))}
        modeling={view === 'walk' ? undefined : modeling}
        selectedBlocks={studio.blockIds}
        selectedMeasurement={selection?.type === 'measurement' ? selection.id : null}
        onPickBlock={studio.pickBlock}
        onPickMeasurement={(id) => (studio.modelTool === 'erase' ? studio.erase(id) : studio.select({ type: 'measurement', id }))}
        style={style}
        cut={view === 'walk' ? null : cut}
        parallel={parallel}
        onDropItem={() => studio.commit('Object moved', () => floor)}
      />
      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2 max-md:flex-wrap *:pointer-events-auto">
        <div className="flex shrink-0 flex-col items-start gap-2 max-md:contents">
          <div role="group" aria-label="Light" className="flex gap-1 rounded-full bg-card p-1 shadow-card">
            {LIGHTS.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" aria-label={label} title={label} aria-pressed={daylight === id} onClick={() => setDaylight(id)} className={cn('grid size-9 cursor-pointer place-items-center rounded-full', daylight === id ? 'bg-invert text-on-invert' : 'text-muted hover:bg-raised')}><Icon aria-hidden className="size-4" /></button>
            ))}
          </div>
          {view !== 'walk' && <ModelToolbar />}
        </div>
        <div className="relative flex flex-wrap justify-end gap-1.5">
          {view !== 'walk' && <Tabs className="shadow-card" label="Wall display" value={wallLook} onChange={setWallLook} options={WALL_LOOKS} />}
          {view !== 'walk' && (
            <Drop label="View" icon={Eye}>
              <ViewOptions floor={floor} floors={design.floors} look={(from) => scene.current?.look(from)} parallel={parallel} setParallel={setParallel} style={style} setStyle={setStyle} cut={cut} setCut={setCut} />
            </Drop>
          )}
          {view === 'walk' && <VrButton onEnter={() => scene.current!.enterVr()} />}
          <QualityButton />
          <Link to={`/projects/${project.id}/render?floor=${floor.id}`} className={buttonStyles({ variant: 'card', size: 'sm' })}><Aperture aria-hidden className="size-4" />Render</Link>
          <Button variant="card" size="sm" singleFlight onClick={() => act(async () => download(`${name}.png`, await scene.current!.picture()), 'Picture downloaded')}><Camera aria-hidden className="size-4" /><span className="max-sm:sr-only">PNG</span></Button>
          <Drop label="Export" icon={Download}>
            <ul className="space-y-2">
              {FILES.map(({ file, label, note }) => (
                <li key={file} className="flex items-center gap-3">
                  <Button size="sm" singleFlight className="w-16 shrink-0" onClick={() => act(async () => download(`${name}.${file}`, await scene.current!.exportModel(file)), `${label} model downloaded`)}>{label}</Button>
                  <span className="text-xs text-muted">{note}</span>
                </li>
              ))}
            </ul>
          </Drop>
          {cut && view !== 'walk' && <CutBar cut={cut} setCut={setCut} floor={floor} floors={design.floors} />}
        </div>
      </div>
      {answer && <DetailCard detail={answer} onClose={() => setAsked(null)} />}
      {view === 'walk' && <WalkPad />}
      {view !== 'walk' && <ModelToolbar />}
      {view !== 'walk' && <MeasureBox key={studio.modelTool} />}
      {floor.walls.length === 0 && !floor.blocks?.length && studio.modelTool === 'select' && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
          <div className="pointer-events-auto rounded-card bg-card p-6 text-center shadow-float">
            <p className="font-semibold">No walls yet on {floor.name}</p>
            <Button variant="accent" className="mt-3" onClick={() => studio.setTool('wall')}>Draw walls</Button>
            <Button className="mt-3 ml-2" onClick={() => studio.setModelTool('rectangle')}>Draw a shape</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function StudioScreen({ project, catalog }: { project: Project; catalog: Catalog }) {
  const [params] = useSearchParams()
  const studio = useStudioState(project, catalog, params.get('room'), params.get('floor'), params.get('panel') === 'mep')
  const { view, setView, tool, setTool, panel, setPanel, selection, saveState, floor } = studio
  const [saving, setSaving] = useState(false)
  // Two drawings side by side need the width of a laptop.
  const [wide] = useState(() => matchMedia('(min-width: 1024px)').matches)
  const nothingOn = emptyLayers(floor)
  const hiddenCount = studio.hidden.filter((l) => !nothingOn.includes(l)).length
  const open = PANELS.find((p) => p.id === panel)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog')) return
      const key = e.key.toLowerCase()
      if (e.metaKey || e.ctrlKey) {
        if (key !== 'z') return
        e.preventDefault()
        if (e.shiftKey) studio.redo()
        else studio.undo()
        return
      }
      if (view === 'walk') return
      if (key === 'delete' || (key === 'backspace' && tool === 'select')) studio.removeSelection()
      const modelTool = view === '3d' && MODEL_TOOLS.find((t) => t.key.toLowerCase() === key)
      const item = selection?.type === 'item' && floor.items.find((i) => i.id === selection.id)
      if (view === '3d' && key === 'g' && studio.blockIds.length > 1) return studio.commit('Shapes grouped', (f) => groupBlocks(f, studio.blockIds))
      if (key === 'r' && item && studio.modelTool === 'select') return studio.editItem(item.id, 'Object rotated', { rotation: (item.rotation + (e.shiftKey ? 15 : 90)) % 360 })
      if (modelTool) return studio.setModelTool(modelTool.id)
      if (key === 'escape' && tool === 'select' && studio.modelTool === 'select') studio.select(null)
      const shortcut = TOOLS.find((t) => t.key.toLowerCase() === key)
      if (shortcut) setTool(shortcut.id)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  return (
    <StudioContext.Provider value={studio}>
      <div className="flex h-dvh flex-col gap-3 bg-canvas p-3">
        <h1 className="sr-only">Studio {project.name}</h1>
        <header className="flex flex-wrap items-center gap-2">
          <Link to={`/projects/${project.id}`} aria-label="Back to project" className={buttonStyles({ variant: 'card', size: 'icon' })}><ChevronLeft aria-hidden className="size-5" /></Link>
          <div className="mr-auto min-w-0">
            <p className="truncate text-sm font-bold max-sm:max-w-32">{project.name}</p>
            <p role="status" className={cn('flex items-center gap-1 text-xs', saveState === 'error' ? 'text-danger' : 'text-muted')}>
              {saveState === 'saving' ? <LoaderCircle aria-hidden className="size-3 animate-spin" /> : saveState === 'error' ? <CloudOff aria-hidden className="size-3" /> : <CloudCheck aria-hidden className="size-3" />}
              {{ saving: 'Saving', saved: 'Saved', error: 'Not saved' }[saveState]}
              {saveState === 'error' && <button type="button" className="cursor-pointer font-semibold underline" onClick={() => studio.flush()}>Try again</button>}
            </p>
          </div>
          <div className="flex gap-1">
            <Button variant="card" size="icon" aria-label="Undo" title="Undo (⌘Z)" disabled={!studio.canUndo} onClick={studio.undo}><Undo2 aria-hidden className="size-4" /></Button>
            <Button variant="card" size="icon" aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!studio.canRedo} onClick={studio.redo}><Redo2 aria-hidden className="size-4" /></Button>
          </div>
          <Tabs className="max-sm:order-last max-sm:w-full max-sm:justify-center" label="Views" value={view} onChange={(v) => {
            studio.setModelTool('select')
            setView(v)
          }} options={[{ value: '2d', label: '2D' }, ...(wide || view === 'split' ? [{ value: 'split' as const, label: '2D + 3D' }] : []), { value: '3d', label: '3D' }, { value: 'walk', label: 'Walk' }]} />
          <HelpButton size="icon" className="max-sm:hidden" />
          <Button variant="accent" onClick={() => setSaving(true)}><Save aria-hidden className="size-4" /><span className="max-sm:sr-only">Save revision</span></Button>
        </header>

        <div className="relative flex min-h-0 flex-1 gap-3 max-md:flex-col-reverse">
          <nav aria-label="Studio tools" className="no-scrollbar flex shrink-0 gap-1 overflow-auto rounded-hero bg-ink p-2 shadow-float md:flex-col">
            {PANELS.map((p) => <RailButton key={p.id} label={p.label} icon={p.icon} active={panel === p.id} count={p.id === 'layers' ? hiddenCount : 0} onClick={() => setPanel(panel === p.id ? null : p.id)} />)}
            <span aria-hidden className="mx-1 my-1 shrink-0 bg-white/15 max-md:w-px md:h-px" />
            {TOOLS.map((t) => <RailButton key={t.id} label={t.label} icon={t.icon} hint={t.key} active={tool === t.id && (view === '2d' || view === 'split')} onClick={() => {
              setTool(t.id)
              if (t.id === 'select' && view !== 'split') setView('2d')
            }} />)}
          </nav>
          {open && (
            <section aria-label={open.label} className={cn('z-10 flex min-h-0 flex-col gap-3 rounded-card bg-card p-4 shadow-card max-md:absolute max-md:inset-x-0 max-md:bottom-20 max-md:max-h-[55%] max-md:shadow-float md:w-64 lg:w-72', selection && view !== 'walk' && 'max-lg:hidden')}>
              <h2 className="font-display text-base font-semibold">{open.id === 'cabinet' ? 'Custom furniture' : open.label}</h2>
              <open.body />
            </section>
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
            <div className={cn('grid min-h-0 flex-1 gap-3', view === 'split' && 'grid-cols-2')}>
              {(view === '2d' || view === 'split') && <div className="relative min-h-0 overflow-hidden rounded-card bg-card shadow-card"><PlanCanvas /></div>}
              {view !== '2d' && <div className="relative min-h-0 overflow-hidden rounded-card bg-card shadow-card"><Viewport3D key={view === 'split' ? 'split' : 'full'} /></div>}
            </div>
            <BudgetBar />
          </div>
          {/* A panel that opens halfway a drawing would move the model under the pointer. */}
          {selection && view !== 'walk' && studio.modelTool === 'select' && (
            <div className="flex min-h-0 rounded-card bg-card p-4 shadow-card empty:hidden max-md:absolute max-md:inset-x-0 max-md:bottom-20 max-md:z-10 max-md:max-h-[55%] max-md:shadow-float">
              <Inspector />
            </div>
          )}
        </div>
      </div>
      {saving && <SaveRevision onClose={() => setSaving(false)} />}
    </StudioContext.Provider>
  )
}

export function StudioPage() {
  const { id = '' } = useParams()
  const { projects, catalog } = useServices()
  const { data, error, reload } = useResource(`studio-${id}`, async () => {
    const [project, prices] = await Promise.all([projects.get(id), catalog.get()])
    return { project, prices }
  })
  if (error) return <div className="p-6"><ErrorState error={error} onRetry={reload} action={<Link to="/projects" className={buttonStyles({ size: 'sm' })}>Go to projects</Link>} /></div>
  if (!data) return <div className="p-6"><CardSkeleton lines={6} /></div>
  return <StudioScreen key={id} project={data.project} catalog={data.prices} />
}
