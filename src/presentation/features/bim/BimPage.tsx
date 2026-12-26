import { plural } from '@/lib/format'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft, Columns2, Columns3, FileDown, Grid2x2, Maximize2, Minimize2, PencilRuler, ScissorsLineDashed, Search, Square } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { cn } from '@/lib/cn'
import { buildModel, CATEGORIES, CATEGORY, type BimElement, type BimModel } from '@/domain/bim'
import type { Point3 } from '@/domain/geometry'
import type { Catalog } from '@/domain/catalog'
import { CLASH_LABEL, findClashes, type Clash, type ClashKind } from '@/domain/clash'
import type { Design } from '@/domain/design'
import { ifcGuid, writeIfc } from '@/domain/ifcWrite'
import type { LayerId } from '@/domain/layers'
import { versionsOf, type Project } from '@/domain/project'
import { planeOf } from '@/domain/section'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { useSize } from '../../hooks/useSize'
import { useStoredLayers } from '../../hooks/useStoredLayers'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { download, fileName } from '../../ui/download'
import { elementColor } from '../../ui/elementColor'
import { Input, Select } from '../../ui/Field'
import { LayerList } from '../../ui/LayerList'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { useToast } from '../../ui/useToast'
import { HelpButton } from '../guide/HelpButton'
import { ClashView, ScheduleView } from './Lists'
import { PlanView } from './PlanView'
import { SectionView } from './SectionView'
import { viewGroups, type View } from './views'

const BimScene = lazy(async () => ({ default: (await import('../../three/BimScene')).BimScene }))

/** Below this width one view fills the screen, picked from a list. */
const WIDE = 1000
const LAYOUTS = [{ count: 1, icon: Square, label: 'One view' }, { count: 2, icon: Columns2, label: 'Two views' }, { count: 3, icon: Columns3, label: 'Three views' }, { count: 4, icon: Grid2x2, label: 'Four views' }]
const TILES: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 grid-rows-2' }
const PAPER = { colour: 'from-card to-accent-soft', white: 'from-card to-info-soft', services: 'from-card to-warning-soft' }
/** Layers that only mean something while drawing in the studio. */
const NOT_HERE: readonly LayerId[] = ['finishes', 'dimensions', 'trace']

function Browser({ groups, shown, active, onOpen, onPreset }: { groups: ReturnType<typeof viewGroups>; shown: readonly string[]; active: string; onOpen: (id: string) => void; onPreset: (ids: string[]) => void }) {
  const [query, setQuery] = useState('')
  const plan = groups[0]!.views[0]!.id
  return (
    <nav aria-label="View list" className="flex min-h-0 flex-col rounded-card bg-card p-3 shadow-card">
      <Input className="h-10 px-3" type="search" aria-label="Search views" placeholder="Search views" icon={<Search aria-hidden className="size-4" />} value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="my-2 flex gap-1">
        <Button size="sm" className="flex-1" onClick={() => onPreset([plan, '3d-colour', 'cut-a', 'list-door'])}>Drawing set</Button>
        <Button size="sm" className="flex-1" onClick={() => onPreset(['3d-colour', '3d-white', '3d-services'])}>3D set</Button>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {groups.map(({ label, icon: Icon, views }) => {
          const found = views.filter((v) => `${label} ${v.label}`.toLowerCase().includes(query.trim().toLowerCase()))
          return found.length > 0 && (
            <details key={label} open>
              <summary className="flex min-h-8 cursor-pointer items-center gap-2 text-xs font-semibold text-muted"><Icon aria-hidden className="size-4" />{label}</summary>
              <ul className="ml-2 border-l border-line pl-2">
                {found.map((v) => (
                  <li key={v.id}><button type="button" aria-current={v.id === active || undefined} onClick={() => onOpen(v.id)} className={cn('min-h-8 w-full cursor-pointer rounded-lg px-2 text-left text-sm', v.id === active ? 'bg-invert font-medium text-on-invert' : shown.includes(v.id) ? 'bg-raised font-medium' : 'hover:bg-raised')}>{v.label}</button></li>
                ))}
              </ul>
            </details>
          )
        })}
      </div>
    </nav>
  )
}

function Properties({ project, model, clashes, selection, onSelect, onOpen }: { project: Project; model: BimModel; clashes: readonly Clash[]; selection: readonly BimElement[]; onSelect: (ids: string[]) => void; onOpen: (id: string) => void }) {
  const row = (name: string, value: ReactNode) => <div key={name} className="flex justify-between gap-3 py-1.5 text-xs"><dt className="shrink-0 text-muted">{name}</dt><dd className="min-w-0 text-right font-medium break-words">{value}</dd></div>
  const [element] = selection
  if (!element) {
    return (
      <>
        <p className="mb-2 text-xs text-muted">Click any part in a plan, 3D view, section or schedule. Every view highlights the same part.</p>
        <ul>
          {CATEGORIES.map((c) => <li key={c}><button type="button" onClick={() => onOpen(`list-${c}`)} className="flex min-h-9 w-full cursor-pointer items-center justify-between rounded-lg px-2 text-sm hover:bg-raised"><span>{CATEGORY[c]}</span><span className="font-semibold tabular">{model.elements.filter((e) => e.category === c).length}</span></button></li>)}
        </ul>
        <button type="button" onClick={() => onOpen('clash')} className="mt-2 w-full cursor-pointer rounded-xl bg-raised p-3 text-left text-sm hover:bg-control">
          <strong>Clash check</strong>
          {(Object.keys(CLASH_LABEL) as ClashKind[]).map((k) => <span key={k} className="flex justify-between text-xs"><span className="text-muted">{CLASH_LABEL[k]}</span><span className="tabular">{clashes.filter((c) => c.kind === k).length}</span></span>)}
        </button>
      </>
    )
  }
  if (selection.length > 1) {
    return (
      <>
        <p className="mb-2 text-sm font-semibold">{plural(selection.length, 'element')} selected</p>
        <ul>{selection.map((e) => <li key={e.id}><button type="button" onClick={() => onSelect([e.id])} className="min-h-9 w-full cursor-pointer rounded-lg px-2 text-left text-sm hover:bg-raised">{e.mark} {e.name}</button></li>)}</ul>
      </>
    )
  }
  const level = model.levels.find((l) => l.id === element.levelId)!
  const found = clashes.filter((c) => c.a.id === element.id || c.b.id === element.id)
  return (
    <>
      <p className="text-xs text-muted">{CATEGORY[element.category]}</p>
      <p className="mb-2 text-base font-semibold">{element.mark} {element.name}</p>
      <dl className="divide-y divide-line">
        {row('Floor', level.name)}
        {element.facts.map(([name, value]) => row(name, value))}
        {row('IFC GlobalId', <code className="break-all">{ifcGuid(`${project.id}/${element.id}`)}</code>)}
      </dl>
      {found.map((c) => <p key={c.id} className="mt-2 rounded-xl bg-warning-soft p-2 text-xs text-warning">{CLASH_LABEL[c.kind]}: {c.a.id === element.id ? `${c.b.mark} ${c.b.name}` : `${c.a.mark} ${c.a.name}`}. {c.detail}</p>)}
      <Link to={`/projects/${project.id}/studio?floor=${level.id}${element.system ? '&panel=mep' : ''}`} className={buttonStyles({ size: 'sm', className: 'mt-3 w-full' })}><PencilRuler aria-hidden className="size-3.5" />Edit in studio</Link>
    </>
  )
}

const useModel = (design: Design, catalog: Catalog) => useMemo(() => {
  const model = buildModel(design, catalog)
  return { model, clashes: findClashes(model) }
}, [design, catalog])

function Workspace({ project, catalog }: { project: Project; catalog: Catalog }) {
  const [params, setParams] = useSearchParams()
  const toast = useToast()
  const versions = versionsOf(project)
  const version = versions.find((v) => v.id === params.get('rev')) ?? versions[0]!
  const { design } = version
  const { model, clashes } = useModel(design, catalog)
  const [hidden, setHidden] = useStoredLayers(project.id)
  const [selected, setSelected] = useState<readonly string[]>([])
  const [clash, setClash] = useState<Clash | null>(null)
  const [cut, setCut] = useState({ a: model.bounds.center.y, b: model.bounds.center.x })
  const [open3d, setOpen3d] = useState(false)
  const [side, setSide] = useState<'props' | 'layers'>('props')
  const [frame, size] = useSize<HTMLDivElement>()

  const groups = viewGroups(model.levels)
  const all = groups.flatMap((g) => g.views)
  const first = all[0]!.id
  const asked = (params.get('views') ?? '').split(',').filter((id) => all.some((v) => v.id === id)).slice(0, 4)
  const panes = asked.length ? asked : [first, '3d-colour', 'cut-a', 'list-door']
  const focus = Math.min(panes.length - 1, Math.max(0, Number(params.get('focus')) || 0))
  const full = params.has('full')
  const wide = size.width >= WIDE
  const shown = wide && !full ? panes.map((id, i) => ({ id, i })) : [{ id: panes[focus]!, i: focus }]

  const set = (next: { views?: string[]; focus?: number; full?: boolean; rev?: string }) => setParams((p) => {
    if (next.views) p.set('views', next.views.join(','))
    if (next.focus !== undefined) p.set('focus', String(next.focus))
    if (next.full !== undefined) {
      if (next.full) p.set('full', '1')
      else p.delete('full')
    }
    if (next.rev) p.set('rev', next.rev)
    return p
  }, { replace: true })
  const open = (id: string) => {
    const at = panes.indexOf(id)
    if (at >= 0) set({ focus: at })
    else set({ views: panes.with(focus, id) })
  }
  const select = (ids: string[]) => {
    setClash(null)
    setSelected(ids)
  }
  const pick = (id: string | null) => select(id ? [id] : [])

  const visible = useMemo(() => model.elements.filter((e) => !e.layer || !hidden.includes(e.layer)), [model, hidden])
  const solid = useMemo(() => visible.filter((e) => e.category !== 'space' && e.category !== 'ceiling'), [visible])
  const building = useMemo(() => solid.filter((e) => e.category !== 'pipe' && e.category !== 'fixture'), [solid])
  const chosen = useMemo(() => new Set(selected), [selected])
  const plane = useMemo(() => (open3d ? planeOf('a', model, cut) : null), [open3d, model, cut])
  const marker: Point3 | null = clash?.at ?? null

  const body = (view: View) => {
    if (view.kind === 'plan') return <PlanView floor={design.floors.find((f) => f.id === view.levelId)!} model={model} catalog={catalog} hidden={hidden} selected={chosen} cut={cut} onPick={pick} onOpenSection={(id) => open(`cut-${id}`)} />
    if (view.kind === 'section') return <SectionView id={view.section} plane={planeOf(view.section, model, cut)} model={model} elements={visible} grid={!hidden.includes('grid')} selected={chosen} onPick={pick} />
    if (view.kind === 'schedule') return <ScheduleView model={model} category={view.category} code={project.code} selected={chosen} onSelect={select} />
    if (view.kind === 'clash') return <ClashView clashes={clashes} model={model} projectId={project.id} current={clash?.id ?? null} onSelect={(c) => {
      setClash(c)
      setSelected([c.a.id, c.b.id])
      setCut({ a: c.at.y, b: c.at.x })
    }} />
    return <Suspense fallback={null}><BimScene model={model} elements={view.look === 'white' ? building : solid} look={view.look} plane={plane} selected={chosen} marker={marker} onPick={pick} /></Suspense>
  }
  const tools = (view: View) => {
    if (view.kind === 'model') return <Button size="sm" variant={open3d ? 'ink' : 'soft'} aria-pressed={open3d} onClick={() => setOpen3d(!open3d)}><ScissorsLineDashed aria-hidden className="size-3.5" />Cut</Button>
    if (view.kind !== 'section' || (view.section !== 'a' && view.section !== 'b')) return null
    const key = view.section
    const [min, max] = key === 'a' ? [model.bounds.minY, model.bounds.maxY] : [model.bounds.minX, model.bounds.maxX]
    return <input type="range" aria-label="Section position" title="Move the section position" min={Math.round(min)} max={Math.round(max)} step={50} value={cut[key]} onChange={(e) => setCut({ ...cut, [key]: Number(e.target.value) })} className="w-24 accent-accent" />
  }
  const exportIfc = () => {
    const now = new Date().toISOString()
    download(`${fileName(project.code, version.label)}.ifc`, writeIfc(model, project, now, elementColor), 'application/x-step')
    toast({ title: 'IFC file created', description: `${plural(model.elements.length, 'element')}, IFC4 format. Open it in Revit, ArchiCAD, Navisworks or Bonsai.` })
  }

  return (
    <main className="flex h-dvh flex-col gap-3 bg-canvas p-3">
      <header className="flex flex-wrap items-center gap-2">
        <Link to={`/projects/${project.id}`} aria-label="Back to project" className={buttonStyles({ variant: 'card', size: 'icon' })}><ArrowLeft aria-hidden className="size-4" /></Link>
        <div className="mr-auto min-w-0">
          <h1 className="truncate font-display text-lg leading-tight font-semibold">BIM model</h1>
          <p className="truncate text-xs text-muted">{project.name}</p>
        </div>
        <HelpButton size="icon" />
        <Select tone="card" className="w-44" aria-label="Design version" value={version.id} onChange={(e) => {
          select([])
          set({ rev: e.target.value })
        }} options={versions.map((v) => ({ value: v.id, label: v.label }))} />
        {wide && (
          <div role="group" aria-label="Number of views" className="flex gap-0.5 rounded-lg bg-card p-1 shadow-card">
            {LAYOUTS.map(({ count, icon: Icon, label }) => {
              const active = panes.length === count && !full
              return <Button key={count} size="icon-sm" variant={active ? 'ink' : 'ghost'} aria-label={label} title={label} aria-pressed={active} onClick={() => {
                const spare = [first, '3d-colour', 'cut-a', 'list-door', '3d-services'].filter((id) => !panes.includes(id))
                set({ views: [...panes, ...spare].slice(0, count), focus: Math.min(focus, count - 1), full: false })
              }}><Icon aria-hidden className="size-4" /></Button>
            })}
          </div>
        )}
        <Button variant="accent" onClick={exportIfc}><FileDown aria-hidden className="size-4" />Export IFC</Button>
      </header>

      <div ref={frame} className={cn('min-h-0 flex-1', wide ? 'grid grid-cols-[13rem_minmax(0,1fr)_16rem] gap-3' : 'flex flex-col gap-3 overflow-y-auto')}>
        {wide
          ? <Browser groups={groups} shown={panes} active={panes[focus]!} onOpen={open} onPreset={(views) => set({ views, focus: 0, full: false })} />
          : <Select tone="card" className="w-full" aria-label="Views" value={panes[focus]} onChange={(e) => open(e.target.value)} options={groups.flatMap((g) => g.views.map((v) => ({ value: v.id, label: g.label === 'Floor plan' ? `Plan ${v.label}` : v.label })))} />}

        <div className={cn('grid min-h-0 gap-3', wide ? (full ? TILES[1] : TILES[panes.length]) : 'h-[62dvh] shrink-0')}>
          {shown.map(({ id, i }) => {
            const view = all.find((v) => v.id === id)!
            const active = i === focus
            return (
              <section key={`${i}-${id}`} aria-label={view.label} onPointerDownCapture={() => active || set({ focus: i })} className={cn('flex min-h-0 min-w-0 flex-col overflow-hidden rounded-card bg-card shadow-card', active && wide && !full && 'outline-2 outline-accent')}>
                <div className="flex min-h-11 items-center gap-2 border-b border-line pr-1.5 pl-3">
                  <h2 className="mr-auto truncate text-sm font-semibold">{view.kind === 'plan' ? `Plan ${view.label}` : view.label}</h2>
                  {tools(view)}
                  {wide && <Button size="icon-sm" variant="ghost" aria-label={full ? 'Back to all views' : `Enlarge ${view.label}`} onClick={() => set({ focus: i, full: !full })}>{full ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />}</Button>}
                </div>
                <div className={cn('relative min-h-0 flex-1', view.kind === 'model' && `bg-linear-to-b ${PAPER[view.look]}`)}>{body(view)}</div>
              </section>
            )
          })}
        </div>

        <aside aria-label="Properties" className="flex min-h-0 shrink-0 flex-col rounded-card bg-card p-3 shadow-card">
          <Tabs className="mb-3 self-start" label="Panel" value={side} onChange={setSide} options={[{ value: 'props', label: 'Properties' }, { value: 'layers', label: 'Layers' }]} />
          <div className="min-h-0 flex-1 overflow-y-auto">
            {side === 'layers'
              ? <LayerList hidden={hidden} onChange={setHidden} without={NOT_HERE} />
              : <Properties project={project} model={model} clashes={clashes} selection={model.elements.filter((e) => chosen.has(e.id))} onSelect={select} onOpen={open} />}
          </div>
        </aside>
      </div>
    </main>
  )
}

/** The design as one building model, seen through several linked views, in the manner of BIM software. */
export function BimPage() {
  const { id = '' } = useParams()
  const { projects, catalog } = useServices()
  const { data, error, reload } = useResource(`bim-${id}`, async () => {
    const [project, prices] = await Promise.all([projects.get(id), catalog.get()])
    return { project, prices }
  })
  if (error) return <div className="p-6"><ErrorState error={error} onRetry={reload} action={<Link to="/projects" className={buttonStyles({ size: 'sm' })}>Go to projects</Link>} /></div>
  if (!data) return <div className="p-6"><CardSkeleton lines={6} /></div>
  const { project, prices } = data
  if (!project.design.floors.some((f) => f.walls.length)) {
    return <main className="p-6"><h1 className="mb-4 font-display text-2xl font-semibold">BIM model {project.name}</h1><EmptyState title="No walls yet" action={<Link to={`/projects/${id}/studio`} className={buttonStyles({ variant: 'accent' })}>Draw in studio</Link>}>Redroom builds the BIM model from the walls, doors, rooms, furniture and MEP lines you draw in the studio.</EmptyState></main>
  }
  return <Workspace key={id} project={project} catalog={prices} />
}
