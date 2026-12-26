import { useEffect, useRef, useState } from 'react'
import { Aperture, Download, ImagePlus, Moon, Sun, Sunset, X } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { cn } from '@/lib/cn'
import { date } from '@/lib/format'
import { emptyLayers, type LayerId } from '@/domain/layers'
import { SYSTEMS } from '@/domain/mepCatalog'
import { LIVE, rendersOf, versionsOf, type Render } from '@/domain/project'
import { useAction } from '../../hooks/useAction'
import { useFileUrl } from '../../hooks/useFileUrl'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { currentTier, QUALITY as DEVICE } from '../../three/quality'
import { canTrace } from '../../three/pathTrace'
import { Scene3D, type CameraMode, type Daylight, type SceneApi } from '../../three/Scene3D'
import { WalkPad } from '../../three/WalkPad'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { fileName } from '../../ui/download'
import { Input, Select } from '../../ui/Field'
import { Labeled } from '../../ui/Labeled'
import { LayerFold } from '../../ui/LayerList'
import { PageHeader } from '../../ui/PageHeader'
import { RemoveButton } from '../../ui/RemoveButton'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { useToast } from '../../ui/useToast'

const SIZES = [
  { value: '1920x1080', label: 'Full HD 16:9, 1920 × 1080' },
  { value: '3840x2160', label: '4K 16:9, 3840 × 2160' },
  { value: '2400x1800', label: '4:3, 2400 × 1800' },
  { value: '1600x1600', label: 'Square, 1600 × 1600' },
  { value: '1080x1920', label: 'Portrait 9:16, 1080 × 1920' },
]
const QUALITY = [
  { value: '0', label: 'Fast, without bounced light' },
  { value: '64', label: 'Draft, 64 samples' },
  { value: '256', label: 'Good, 256 samples' },
  { value: '1024', label: 'Final, 1,024 samples' },
]
const LIGHT = { day: { label: 'Day', icon: Sun }, evening: { label: 'Evening', icon: Sunset }, night: { label: 'Night', icon: Moon } }

function Picture({ render, name, onRemove }: { render: Render; name: string; onRemove: () => Promise<void> }) {
  const url = useFileUrl(render.imageId)
  return (
    <li className="overflow-hidden rounded-2xl bg-raised">
      {url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={render.title} className="aspect-video w-full object-cover" /></a> : <div className="aspect-video animate-pulse bg-control" />}
      <div className="flex items-center gap-2 p-3">
        <p className="mr-auto min-w-0"><span className="block truncate text-sm font-semibold">{render.title}</span><span className="block text-xs text-muted tabular">{render.width} × {render.height}, {date(render.createdAt)}</span></p>
        {url && <a href={url} download={`${fileName(name, render.title)}.png`} aria-label={`Download ${render.title}`} className={buttonStyles({ size: 'sm' })}><Download aria-hidden className="size-3.5" /></a>}
      </div>
      <div className="px-3 pb-3"><RemoveButton label="Delete" warning={`${render.title} will leave this project.`} onRemove={onRemove} /></div>
    </li>
  )
}

/** Points a camera at one version of the design and makes a finished picture of it. */
export function RenderPage() {
  const { id = '' } = useParams()
  const { projects, catalog } = useServices()
  const act = useAction()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const { data, error, reload, setData } = useResource(`render-${id}`, async () => {
    const [project, prices] = await Promise.all([projects.get(id), catalog.get()])
    return { project, prices }
  })
  const scene = useRef<SceneApi>(null)
  const stage = useRef<HTMLDivElement>(null)
  const job = useRef<AbortController | null>(null)
  const [mode, setMode] = useState<CameraMode>('orbit')
  const [daylight, setDaylight] = useState<Daylight>('day')
  const [size, setSize] = useState(SIZES[0]!.value)
  const [samples, setSamples] = useState(() => (canTrace() ? DEVICE[currentTier()].samples : '0'))
  const [title, setTitle] = useState('')
  const [hidden, setHidden] = useState<LayerId[]>([...SYSTEMS])
  /** Undefined when idle, null while preparing, then 0 to 1. */
  const [progress, setProgress] = useState<number | null>()
  useEffect(() => () => job.current?.abort(), [])
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <CardSkeleton lines={8} />

  const { project, prices } = data
  const versions = versionsOf(project)
  const version = versions.find((v) => v.id === params.get('rev')) ?? versions[0]!
  const { floors } = version.design
  const floor = floors.find((f) => f.id === params.get('floor')) ?? floors[0]!
  const set = (key: string, value: string) => setParams((p) => {
    p.set(key, value)
    return p
  }, { replace: true })
  const [width, height] = size.split('x').map(Number) as [number, number]
  const busy = progress !== undefined
  const pictures = rendersOf(project, version)

  async function start() {
    const control = new AbortController()
    job.current = control
    setProgress(null)
    // A canvas keeps the GPU context it was first given, so each run gets a new one.
    const canvas = document.createElement('canvas')
    canvas.className = 'size-full'
    stage.current!.replaceChildren(canvas)
    const result = await act(async () => {
      try {
        const blob = samples === '0'
          ? await scene.current!.picture({ width, height })
          : await scene.current!.trace({ canvas, width, height, samples: Number(samples), signal: control.signal, onProgress: setProgress })
        return await projects.addRender(id, blob, { title: title.trim() || `${floor.name}, ${LIGHT[daylight].label.toLowerCase()}`, width, height, revision: version.revision?.number ?? null })
      } catch (reason) {
        if (control.signal.aborted) return null
        throw reason
      }
    })
    stage.current?.replaceChildren()
    setProgress(undefined)
    if (!result) return
    toast({ title: result.value ? 'Render saved to the project' : 'Render stopped' })
    if (result.value) setData({ project: result.value, prices })
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Projects', to: '/projects' }, { label: project.name, to: `/projects/${id}` }]}
        title="3D render"
        actions={<Link to={`/projects/${id}/drawings?sheet=render&rev=${version.id}`} className={buttonStyles({ variant: 'card' })}>Use in working drawings</Link>}
      />
      {floor.walls.length === 0 ? (
        <EmptyState title={`${floor.name} has no walls yet`} action={<Link to={`/projects/${id}/studio?floor=${floor.id}`} className={buttonStyles({ variant: 'accent' })}>Draw in studio</Link>} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-label="Camera shot" className="grid place-items-center overflow-hidden rounded-card bg-ink shadow-card">
            <div className="relative max-h-[70dvh] max-w-full" style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, calc(70dvh * ${width / height}))` }}>
              <Scene3D key={`${mode}-${version.id}-${floor.id}`} ref={scene} floors={floors} floor={floor} catalog={prices} mode={mode} daylight={daylight} hidden={hidden} />
              <div ref={stage} className={cn('absolute inset-0', !progress && 'invisible')} />
              {mode === 'walk' && !busy && <WalkPad />}
              {busy && (
                <div role="status" className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-2xl bg-ink/85 p-3 text-sm text-white">
                  <span className="min-w-0 flex-1">
                    <span className="mb-1.5 block tabular">{progress === null ? 'Preparing light and materials' : `${Math.floor(progress * 100)}% of ${samples} samples`}</span>
                    <span className="block h-1.5 rounded-full bg-white/20"><span className="block h-full rounded-full bg-accent" style={{ width: `${(progress ?? 0) * 100}%` }} /></span>
                  </span>
                  <Button size="sm" variant="onInk" onClick={() => job.current?.abort()}><X aria-hidden className="size-3.5" />Stop</Button>
                </div>
              )}
            </div>
          </section>
          <Card>
            <fieldset disabled={busy} className="space-y-4">
              <Tabs label="Camera" value={mode} onChange={setMode} options={[{ value: 'orbit', label: 'From outside' }, { value: 'walk', label: 'Inside' }]} />
              <Labeled label="Design version"><Select className="w-full" value={version.id} onChange={(e) => set('rev', e.target.value)} options={versions.map((v) => ({ value: v.id, label: v.label }))} /></Labeled>
              {floors.length > 1 && <Labeled label="Floor"><Select className="w-full" value={floor.id} onChange={(e) => set('floor', e.target.value)} options={floors.map((f) => ({ value: f.id, label: f.name }))} /></Labeled>}
              <div role="group" aria-label="Light" className="grid grid-cols-3 gap-1.5">
                {(Object.keys(LIGHT) as Daylight[]).map((key) => {
                  const { label, icon: Icon } = LIGHT[key]
                  return <button key={key} type="button" aria-pressed={daylight === key} onClick={() => setDaylight(key)} className={cn('grid min-h-14 cursor-pointer place-items-center rounded-2xl py-2 text-xs font-semibold', daylight === key ? 'bg-invert text-on-invert' : 'bg-raised text-muted hover:text-fg')}><Icon aria-hidden className="mb-1 size-4" />{label}</button>
                })}
              </div>
              <Labeled label="Size"><Select className="w-full" value={size} onChange={(e) => setSize(e.target.value)} options={SIZES} /></Labeled>
              <Labeled label="Quality" hint={canTrace() ? 'More samples give less noise and take longer.' : 'This browser has no WebGPU. Use a recent Chrome, Edge or Safari to render bounced light.'}>
                <Select className="w-full" value={samples} onChange={(e) => setSamples(e.target.value)} options={canTrace() ? QUALITY : QUALITY.slice(0, 1)} />
              </Labeled>
              <Labeled label="Title"><Input value={title} placeholder={`${floor.name}, ${LIGHT[daylight].label.toLowerCase()}`} onChange={(e) => setTitle(e.target.value)} /></Labeled>
              <LayerFold hidden={hidden} onChange={setHidden} view="3D" without={emptyLayers(floor)} />
              <Button variant="accent" className="w-full" loading={busy} onClick={start}><Aperture aria-hidden className="size-4" />Start render</Button>
              <p className="text-xs text-muted">{mode === 'walk' ? 'Drag to look around, WASD or arrows to walk.' : 'Drag to turn, scroll to get closer.'}</p>
            </fieldset>
          </Card>
        </div>
      )}
      <Card className="mt-4">
        <CardHeader title={`Renders of ${version.id === LIVE ? 'the current design' : version.label.toLowerCase()}`} />
        {pictures.length === 0 ? <p className="flex items-center gap-2 text-sm text-muted"><ImagePlus aria-hidden className="size-4" />No pictures yet. Set the camera, then click Start render.</p> : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pictures.map((r) => <Picture key={r.id} render={r} name={project.name} onRemove={async () => {
              const result = await act(() => projects.removeRender(id, r), `${r.title} deleted`)
              if (result) setData({ project: result.value, prices })
            }} />)}
          </ul>
        )}
      </Card>
    </>
  )
}
