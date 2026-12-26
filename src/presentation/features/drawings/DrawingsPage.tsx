import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AirVent, Aperture, FileDown, Files, FireExtinguisher, History, Printer, type LucideIcon } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { dayOf } from '@/lib/day'
import { date, plural } from '@/lib/format'
import type { Floor } from '@/domain/design'
import { writeDxf } from '@/domain/dxfWrite'
import { mepOf } from '@/domain/mep'
import { MEP_GROUPS } from '@/domain/mepCatalog'
import { rendersOf, versionsOf } from '@/domain/project'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { useToast } from '../../ui/useToast'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { download, fileName } from '../../ui/download'
import { Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { DISCIPLINE_ICON } from '../../ui/icons'
import { PageHeader } from '../../ui/PageHeader'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { DrawingSheet } from './DrawingSheet'
import { SHEETS, type SheetKind } from './sheets'

const KINDS = Object.keys(SHEETS) as SheetKind[]
const SHEET_ICON: Record<SheetKind, LucideIcon> = { plan: DISCIPLINE_ICON.architecture, furniture: DISCIPLINE_ICON.interior, plumbing: DISCIPLINE_ICON.plumbing, electrical: DISCIPLINE_ICON.electrical, hvac: AirVent, fire: FireExtinguisher, render: Aperture }
/** 420 mm at 96 dpi. */
const PAPER_PX = (420 / 25.4) * 96

/** Shrinks the A3 paper to the width of the page. Print ignores the scale. */
function Paper({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(1)
  useEffect(() => {
    const el = frame.current!
    const watch = new ResizeObserver(() => setFit(Math.min(1, el.clientWidth / PAPER_PX)))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return (
    <div ref={frame} className="overflow-hidden rounded-card shadow-card" style={{ height: `calc(297mm * ${fit})` }}>
      <div className="print-sheet print-a3 origin-top-left" style={{ width: '420mm', transform: `scale(${fit})` }}>{children}</div>
    </div>
  )
}

/** Technical drawings of any version of the design, one sheet at a time or as a set. */
export function DrawingsPage() {
  const { id = '' } = useParams()
  const { projects, catalog, settings } = useServices()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const { data, error, reload } = useResource(`drawings-${id}`, async () => {
    const [project, prices, company] = await Promise.all([projects.get(id), catalog.get(), settings.get()])
    return { project, prices, company, today: dayOf(new Date().toISOString()) }
  })
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <CardSkeleton lines={8} />

  const { project, prices, company, today } = data
  const versions = versionsOf(project)
  const version = versions.find((v) => v.id === params.get('rev')) ?? versions[0]!
  const { floors } = version.design
  const floor = floors.find((f) => f.id === params.get('floor')) ?? floors[0]!
  const kind = KINDS.find((k) => k === params.get('sheet')) ?? (params.get('sheet') === 'all' ? 'all' : 'plan')
  const count = (k: SheetKind, f: Floor) => (k === 'plan' ? f.walls.length : k === 'furniture' ? f.items.length : k === 'render' ? rendersOf(project, version).length : mepOf(f).runs.filter((r) => MEP_GROUPS[k].systems.includes(r.system)).length)
  const full = [
    ...floors.flatMap((f) => KINDS.filter((k) => k !== 'render' && f.walls.length > 0 && count(k, f) > 0).map((k) => ({ floor: f, kind: k }))),
    ...(count('render', floor) ? [{ floor, kind: 'render' as const }] : []),
  ]
  const sheets = kind === 'all' ? full : [{ floor, kind }]
  const set = (key: string, value: string) => setParams((p) => {
    p.set(key, value)
    return p
  }, { replace: true })
  const isMep = kind !== 'all' && kind !== 'plan' && kind !== 'furniture' && kind !== 'render'
  const fill = kind === 'render' ? `/projects/${id}/render?rev=${version.id}` : `/projects/${id}/studio?floor=${floor.id}${isMep ? '&panel=mep' : ''}`
  const drawn = floors.some((f) => f.walls.length > 0)

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Projects', to: '/projects' }, { label: project.name, to: `/projects/${id}` }]}
        title="Working drawings"
        actions={
          <>
            <Link to={`/projects/${id}/versions?to=${version.id}`} className={buttonStyles({ variant: 'card' })}><History aria-hidden className="size-4" />Versions</Link>
            <Button variant="card" disabled={floor.walls.length === 0} onClick={() => {
              download(`${fileName(project.code, project.name, version.label, floor.name)}.dxf`, writeDxf(floor), 'application/dxf')
              toast({ title: `DXF ${floor.name} downloaded`, description: 'Units in millimeters, one layer per discipline. Open it in AutoCAD, ZWCAD or another CAD program.' })
            }}><FileDown aria-hidden className="size-4" />DXF</Button>
            <Button variant="accent" disabled={!drawn} onClick={() => print()}><Printer aria-hidden className="size-4" />{kind === 'all' ? `PDF, ${plural(full.length, 'sheet')}` : 'PDF of this sheet'}</Button>
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Select tone="card" aria-label="Design version" value={version.id} onChange={(e) => set('rev', e.target.value)} options={versions.map((v) => ({ value: v.id, label: v.revision ? `${v.label}, ${date(v.revision.createdAt)}` : v.label }))} />
        {floors.length > 1 && kind !== 'all' && <Select tone="card" aria-label="Floor" value={floor.id} onChange={(e) => set('floor', e.target.value)} options={floors.map((f) => ({ value: f.id, label: f.name }))} />}
      </div>
      <div className="mb-4">
        <FilterChips<SheetKind | 'all'> look="line" label="Sheet" value={kind} onChange={(k) => set('sheet', k)} options={[{ value: 'all', label: 'Full set', icon: Files, count: full.length }, ...KINDS.map((value) => ({ value, label: SHEETS[value].label, icon: SHEET_ICON[value], count: count(value, floor) }))]} />
      </div>
      {!drawn || (kind !== 'all' && kind !== 'render' && floor.walls.length === 0) ? (
        <EmptyState title={`${floor.name} has no walls yet`} action={<Link to={fill} className={buttonStyles({ variant: 'accent' })}>Draw in studio</Link>} />
      ) : (
        <div className="space-y-4">
          {kind !== 'all' && count(kind, floor) === 0 && <p className="rounded-card bg-warning-soft p-4 text-sm text-warning">This sheet is still empty. <Link to={fill} className="font-semibold underline">{kind === 'render' ? 'Create a 3D render first.' : 'Add its content in the studio.'}</Link></p>}
          {sheets.map((sheet) => <Paper key={sheet.floor.id + sheet.kind}><DrawingSheet {...sheet} project={project} version={version} catalog={prices} company={company} today={today} /></Paper>)}
        </div>
      )}
    </>
  )
}
