import { useRef, useState } from 'react'
import { Check, MessageSquareText } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { cn } from '@/lib/cn'
import { date, rupiah } from '@/lib/format'
import { canReview } from '@/domain/access'
import { detailOf, type Target } from '@/domain/detail'
import type { Render } from '@/domain/project'
import { useAccount } from '../../hooks/useAccount'
import { useAction } from '../../hooks/useAction'
import { useFileUrl } from '../../hooks/useFileUrl'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { DetailCard } from '../../three/DetailCard'
import { Scene3D, type CameraMode, type SceneApi } from '../../three/Scene3D'
import { VrButton } from '../../three/VrButton'
import { WalkPad } from '../../three/WalkPad'
import { BrandMark } from '../../ui/BrandMark'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Dialog } from '../../ui/Dialog'
import { Input } from '../../ui/Field'
import { Labeled, TextArea } from '../../ui/Labeled'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { HelpButton } from '../guide/HelpButton'
import { QuotationSheet } from './QuotationSheet'
import { useRevision } from './useRevision'

function Picture({ render }: { render: Render }) {
  const url = useFileUrl(render.imageId)
  if (!url) return null
  return <a href={url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-hero bg-card shadow-card"><img src={url} alt={render.title} className="aspect-video w-full object-cover" /></a>
}

/** What the client sees: the design to walk through, the price, and one decision. */
export function ReviewPage() {
  const { id = '', revisionId = '' } = useParams()
  const { projects, settings } = useServices()
  const act = useAction()
  const account = useAccount()
  const { data, error, reload } = useRevision(id, revisionId)
  const company = useResource('company', settings.get)
  const [mode, setMode] = useState<CameraMode>('orbit')
  const [floorIndex, setFloorIndex] = useState(0)
  const scene = useRef<SceneApi>(null)
  const [asked, setAsked] = useState<Target | null>(null)
  const [asking, setAsking] = useState<'approve' | 'revise' | null>(null)
  const [by, setBy] = useState('')
  const [note, setNote] = useState('')
  if (error) return <div className="p-6"><ErrorState error={error} onRetry={reload} /></div>
  if (!data || !company.data) return <div className="p-6"><CardSkeleton lines={8} /></div>
  const { project, revision, catalog } = data
  const back = account.role === 'client' ? { to: `/portal/${account.id}`, label: 'Back to portal' } : { to: `/projects/${id}`, label: 'Close client view' }
  if (!canReview(account, project, revision)) return <div className="p-6"><EmptyState title="This design is not shared with you" action={<Link to={back.to} className={buttonStyles({ size: 'sm' })}>{back.label}</Link>} /></div>
  const { floors } = revision.design
  const floor = floors[floorIndex] ?? floors[0]!
  const detail = (target: Target) => detailOf(target, floor, catalog, revision.estimate, 'client')
  const answer = mode === 'walk' && asked && detail(asked)
  const pictures = (project.renders ?? []).filter((r) => r.revision === revision.number)
  const ask = (kind: 'approve' | 'revise') => {
    setBy((name) => name || project.client)
    setAsking(kind)
  }

  return (
    <div className="min-h-dvh bg-canvas canvas-glow">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 p-4 sm:px-6">
        <BrandMark className="size-10 shadow-card" />
        <div className="mr-auto min-w-0">
          <h1 className="font-display text-xl font-semibold">{project.name}</h1>
          <p className="text-xs text-muted">{company.data.name}, revision {revision.number}, {date(revision.createdAt)}</p>
        </div>
        <HelpButton size="icon" />
        <Link to={back.to} className={buttonStyles({ variant: 'ghost', size: 'sm' })}>{back.label}</Link>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 px-4 pb-32 sm:px-6">
        {revision.decision && (
          <p className={cn('rounded-card p-4 text-sm', revision.status === 'approved' ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning')}>
            <strong>{revision.status === 'approved' ? 'Approved' : 'Changes requested'} by {revision.decision.by}, {date(revision.decision.at)}.</strong> {revision.decision.note}
          </p>
        )}
        <section aria-label="3D design" className="relative h-[55dvh] min-h-80 overflow-hidden rounded-hero bg-card shadow-card lg:h-[64dvh]">
          <Scene3D key={mode} ref={scene} inspect={{ detail, onPick: setAsked }} floors={floors} floor={floor} catalog={catalog} mode={mode} daylight="day" />
          <div className="absolute top-3 left-3 flex flex-wrap gap-2">
            <Tabs className="shadow-card" label="How to view" value={mode} onChange={setMode} options={[{ value: 'orbit', label: 'From outside' }, { value: 'walk', label: 'Walk inside' }]} />
            {mode === 'walk' && <VrButton onEnter={() => scene.current!.enterVr()} />}
            {floors.length > 1 && <Tabs className="shadow-card" label="Floor" value={String(floorIndex)} onChange={(v) => setFloorIndex(Number(v))} options={floors.map((f, i) => ({ value: String(i), label: f.name }))} />}
          </div>
          {answer && <DetailCard detail={answer} onClose={() => setAsked(null)} />}
          {mode === 'walk' && <WalkPad />}
        </section>
        {pictures.length > 0 && (
          <section aria-label="3D render" className="grid gap-4 sm:grid-cols-2">
            {pictures.map((r) => <Picture key={r.id} render={r} />)}
          </section>
        )}
        <section className="rounded-hero bg-card p-5 shadow-card sm:p-8">
          <QuotationSheet project={project} revision={revision} company={company.data} />
        </section>
      </main>
      {revision.status === 'sent' && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 p-4 sm:px-6">
            <p className="mr-auto"><span className="block text-xs text-muted">Total including VAT</span><strong className="font-display text-lg tabular">{rupiah(revision.estimate.total)}</strong></p>
            <Button variant="outline" onClick={() => ask('revise')}><MessageSquareText aria-hidden className="size-4" />Request changes</Button>
            <Button variant="accent" onClick={() => ask('approve')}><Check aria-hidden className="size-4" />Approve</Button>
          </div>
        </div>
      )}
      {asking && (
        <Dialog title={asking === 'approve' ? 'Approve the design and price?' : 'What needs to change?'} description={asking === 'approve' ? `Revision ${revision.number} at ${rupiah(revision.estimate.total)} becomes the basis for the work.` : 'The designer sees this note on the project page.'} onClose={() => setAsking(null)}>
          <div className="space-y-4">
            <Labeled label="Your name"><Input value={by} onChange={(e) => setBy(e.target.value)} /></Labeled>
            <Labeled label={asking === 'approve' ? 'Notes (optional)' : 'Parts to change'}><TextArea value={note} onChange={setNote} /></Labeled>
            <Button variant="accent" singleFlight className="w-full" onClick={async () => {
              const result = await act(() => projects.decide(id, revisionId, asking === 'approve', by, note), asking === 'approve' ? 'Design approved' : 'Change request sent')
              if (!result) return
              setAsking(null)
              await reload()
            }}>{asking === 'approve' ? 'Approve' : 'Send request'}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
