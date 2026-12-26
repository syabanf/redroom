import { useState } from 'react'
import { Aperture, ArrowLeftRight, DraftingCompass, GitBranch, Printer, RotateCcw } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { cn } from '@/lib/cn'
import { date, rupiah, signedRupiah, plural } from '@/lib/format'
import { floorBounds, type Floor } from '@/domain/design'
import { diffDesigns } from '@/domain/designDiff'
import { compareEstimates, estimate } from '@/domain/estimate'
import type { LayerId } from '@/domain/layers'
import { LIVE, versionsOf } from '@/domain/project'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { ALL_ICON } from '../../ui/icons'
import { ImpactList } from '../../ui/ImpactList'
import { Labeled } from '../../ui/Labeled'
import { LayerFold } from '../../ui/LayerList'
import { PageHeader } from '../../ui/PageHeader'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { RevisionTag } from '../projects/StageTag'
import { CHANGE_KINDS, CHANGE_MARK } from './changeMark'
import { Changelog } from './Changelog'
import { PlanDiff } from './PlanDiff'
import { RestoreDialog } from './RestoreDialog'

/** The history of a design, and what changed between any two versions of it. */
export function VersionsPage() {
  const { id = '' } = useParams()
  const { projects, catalog } = useServices()
  const [params, setParams] = useSearchParams()
  const [restoring, setRestoring] = useState(false)
  const [hidden, setHidden] = useState<LayerId[]>([])
  const { data, error, reload, setData } = useResource(`versions-${id}`, async () => {
    const [project, prices] = await Promise.all([projects.get(id), catalog.get()])
    return { project, prices }
  })
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <CardSkeleton lines={8} />

  const { project, prices } = data
  const versions = versionsOf(project)
  const after = versions.find((v) => v.id === params.get('to')) ?? versions[0]!
  const before = versions.find((v) => v.id === params.get('from')) ?? versions[versions.indexOf(after) + 1] ?? versions[0]!
  const kind = CHANGE_KINDS.find((k) => k === params.get('kind')) ?? 'all'
  const set = (patch: Record<string, string>) => setParams((p) => {
    for (const [key, value] of Object.entries(patch)) p.set(key, value)
    return p
  }, { replace: true })
  const log = params.get('view') === 'log'
  const header = (
    <>
      <PageHeader crumbs={[{ label: 'Projects', to: '/projects' }, { label: project.name, to: `/projects/${id}` }]} kicker={plural(project.revisions.length, 'revision')} title="Versions and changelog" />
      <Tabs className="mb-4" label="Project history" value={log ? 'log' : 'versions'} onChange={(view) => set({ view })} options={[{ value: 'versions', label: 'Compare versions' }, { value: 'log', label: 'Changelog' }]} />
    </>
  )
  if (log) return <>{header}<Changelog project={project} /></>
  if (project.revisions.length === 0) return <>{header}<EmptyState title="No revisions yet" action={<Link to={`/projects/${id}/studio`} className={buttonStyles({ variant: 'accent' })}>Open studio</Link>}>Click Save revision in the studio to lock the first version.</EmptyState></>

  const priced = (v: typeof after) => v.revision?.estimate ?? estimate(v.design, prices, project.rates)
  const changes = diffDesigns(before.design, after.design)
  const impact = compareEstimates(priced(before), priced(after))
  const marks = new Map(changes.map((c) => [c.id, c.kind]))
  const pairs = [...new Set([...after.design.floors, ...before.design.floors].map((f) => f.id))].map((floorId) => {
    const at = (v: typeof after): Floor | undefined => v.design.floors.find((f) => f.id === floorId)
    return { floorId, old: at(before), now: at(after) }
  }).filter(({ old, now }) => old?.walls.length || now?.walls.length)

  return (
    <>
      {header}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="space-y-4">
        <Card>
          <CardHeader title="History" className="mb-2" />
          <ol className="-mx-2 max-h-[70dvh] space-y-1 overflow-y-auto">
            {versions.map((v) => {
              const from = v.revision ? v.revision.base : project.base ?? project.revisions.at(-1)?.number
              return (
                <li key={v.id}>
                  <button type="button" aria-pressed={v === after} onClick={() => {
                    const older = versions[versions.indexOf(v) + 1]
                    set({ to: v.id, from: (older ?? versions[0]!).id })
                  }} className={cn('w-full cursor-pointer rounded-2xl px-3 py-2.5 text-left', v === after ? 'bg-raised' : 'hover:bg-raised')}>
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">{v.label}{v.revision && <RevisionTag status={v.revision.status} />}</span>
                    <span className="block text-xs text-muted tabular">{v.revision ? date(v.revision.createdAt) : `Edited ${date(project.updatedAt)}`}, {rupiah(priced(v).total)}</span>
                    {v.revision?.note && <span className="block text-xs text-body">{v.revision.note}</span>}
                    {from && <span className="mt-0.5 flex items-center gap-1 text-xs text-muted"><GitBranch aria-hidden className="size-3" />from revision {from}</span>}
                  </button>
                </li>
              )
            })}
          </ol>
        </Card>
        <LayerFold hidden={hidden} onChange={setHidden} view="2D" without={['finishes', 'dimensions', 'trace', 'grid']} />
        </div>

        <div className="min-w-0 space-y-4">
          <Card>
            <div className="flex flex-wrap items-end gap-3">
              <Labeled label="From" className="min-w-40 flex-1"><Select className="w-full" value={before.id} onChange={(e) => set({ from: e.target.value })} options={versions.map((v) => ({ value: v.id, label: v.label }))} /></Labeled>
              <Button size="icon" aria-label="Swap versions" onClick={() => set({ from: after.id, to: before.id })}><ArrowLeftRight aria-hidden className="size-4" /></Button>
              <Labeled label="To" className="min-w-40 flex-1"><Select className="w-full" value={after.id} onChange={(e) => set({ to: e.target.value })} options={versions.map((v) => ({ value: v.id, label: v.label }))} /></Labeled>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to={`/projects/${id}/drawings?rev=${after.id}&sheet=all`} className={buttonStyles({ size: 'sm' })}><DraftingCompass aria-hidden className="size-3.5" />Working drawings {after.label.toLowerCase()}</Link>
              <Link to={`/projects/${id}/render?rev=${after.id}`} className={buttonStyles({ size: 'sm' })}><Aperture aria-hidden className="size-3.5" />3D render</Link>
              {after.revision && <Link to={`/projects/${id}/quotation/${after.id}`} className={buttonStyles({ size: 'sm' })}><Printer aria-hidden className="size-3.5" />Quotation</Link>}
              {after.id !== LIVE && <Button size="sm" variant="ghost" onClick={() => setRestoring(true)}><RotateCcw aria-hidden className="size-3.5" />Restore</Button>}
            </div>
          </Card>

          {pairs.map(({ floorId, old, now }) => {
            const frame = floorBounds({ ...(now ?? old)!, walls: [...(old?.walls ?? []), ...(now?.walls ?? [])] })
            return (
              <Card key={floorId}>
                <CardHeader title={(now ?? old)!.name} action={<span className="flex gap-3 text-xs text-muted">{CHANGE_KINDS.map((k) => {
                  const Icon = CHANGE_MARK[k].icon
                  return <span key={k} className="flex items-center gap-1"><Icon aria-hidden className={cn('size-3.5', CHANGE_MARK[k].tone)} />{CHANGE_MARK[k].label}</span>
                })}</span>} />
                <div className="grid gap-4 md:grid-cols-2">
                  {[[before, old], [after, now]].map(([v, floor], i) => {
                    const version = v as typeof after
                    return (
                      <figure key={i}>
                        {floor ? <PlanDiff floor={floor as Floor} frame={frame} catalog={prices} marks={marks} hidden={hidden} label={`${(floor as Floor).name}, ${version.label}`} /> : <div className="grid aspect-4/3 place-items-center rounded-2xl bg-raised text-sm text-muted">This floor does not exist here</div>}
                        <figcaption className="mt-2 text-sm font-semibold">{version.label}</figcaption>
                      </figure>
                    )
                  })}
                </div>
              </Card>
            )
          })}

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Design changes" className="mb-1" />
              <FilterChips look="line" label="Change type" value={kind} onChange={(k) => set({ kind: k })} options={[{ value: 'all' as const, label: 'All', icon: ALL_ICON, count: changes.length }, ...CHANGE_KINDS.map((value) => ({ value, ...CHANGE_MARK[value], count: changes.filter((c) => c.kind === value).length }))]} />
              {changes.length === 0 ? <p className="pt-4 text-sm text-muted">Both versions have the same design.</p> : (
                <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                  {changes.filter((c) => kind === 'all' || c.kind === kind).map((c) => {
                    const Icon = CHANGE_MARK[c.kind].icon
                    return <li key={c.floorId + c.id} className="flex gap-3 py-2.5 text-sm"><Icon aria-label={CHANGE_MARK[c.kind].label} className={cn('mt-0.5 size-4 shrink-0', CHANGE_MARK[c.kind].tone)} /><span className="min-w-0"><span className="block font-medium">{c.label}</span><span className="block text-xs text-muted">{[pairs.length > 1 && c.floor, c.detail].filter(Boolean).join(', ')}</span></span></li>
                  })}
                </ul>
              )}
            </Card>
            <Card>
              <CardHeader title="Price changes" action={<span className="text-sm font-semibold tabular">{signedRupiah(impact.totalDelta)}</span>} />
              <div className="max-h-96 overflow-y-auto"><ImpactList impact={impact} /></div>
            </Card>
          </div>
        </div>
      </div>
      {restoring && after.revision && <RestoreDialog project={project} revision={after.revision} onClose={() => setRestoring(false)} onRestored={(next) => {
        setData({ project: next, prices })
        setRestoring(false)
        set({ to: LIVE, from: after.id })
      }} />}
    </>
  )
}
