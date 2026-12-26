import { useState } from 'react'
import { Aperture, Boxes, DraftingCompass, ExternalLink, FileUp, History, PencilRuler, Plus, Printer, ReceiptText, RotateCcw, Send, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { date, rupiah, rupiahShort, signedRupiah, squareMeters, plural } from '@/lib/format'
import { newId } from '@/lib/id'
import { contractSummary, draftContract, type Contract } from '@/domain/finance'
import { historyOf } from '@/domain/changelog'
import { compareEstimates, estimate, type Estimate } from '@/domain/estimate'
import { DISCIPLINE, disciplineOf, latestShared, LIVE, stageOf, type Brief, type Project, type Revision } from '@/domain/project'
import { analyzeFloor } from '@/domain/rooms'
import { useIsOwner } from '../../hooks/useAccount'
import { useAction } from '../../hooks/useAction'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { BudgetMeter } from '../../ui/BudgetMeter'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Dialog } from '../../ui/Dialog'
import { PageHeader } from '../../ui/PageHeader'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Steps, type Step } from '../../ui/Steps'
import { ContractForm } from '../finance/ContractForm'
import { ContractTag } from '../finance/tags'
import { useFinance } from '../finance/useFinance'
import { BudgetField, ClientFields, DisciplineField, NeedsFields } from './BriefFields'
import { PlanImport } from './PlanImport'
import { LogList } from '../versions/Changelog'
import { RestoreDialog } from '../versions/RestoreDialog'
import { TeamList, TeamPicker } from './TeamPicker'
import { RevisionTag, StageTag } from './StageTag'


function lifecycle(project: Project, live: Estimate): Step[] {
  const stage = stageOf(project)
  const plan = project.design.floors.some((f) => f.walls.length > 0)
  const shared = latestShared(project)
  const marks = [true, plan, live.lines.length > 0, shared !== null && stage !== 'revise', stage === 'approved']
  const current = marks.indexOf(false)
  return [
    { id: 'brief', label: 'Brief', hint: `${project.type}, ${project.style}` },
    { id: 'plan', label: 'Plan and rooms', hint: plan ? `${squareMeters(live.areaM2)} net area` : 'Upload a plan or draw walls' },
    { id: 'design', label: 'Design and estimate', hint: live.lines.length ? plural(live.lines.length, 'cost line') : 'Choose materials and furniture' },
    { id: 'sent', label: 'Sent to client', hint: stage === 'revise' ? 'Client asked for changes' : shared ? `Revision ${shared.number}` : 'Save a revision, then send it' },
    { id: 'approved', label: 'Approved', hint: shared?.status === 'approved' ? `By ${shared.decision?.by}` : undefined },
  ].map((s, i) => ({ ...s, state: marks[i] ? 'done' : i === current ? 'current' : 'upcoming' }))
}

function EditBrief({ project, onClose, onSaved }: { project: Project; onClose: () => void; onSaved: (p: Project) => void }) {
  const { projects } = useServices()
  const act = useAction()
  const [brief, setBrief] = useState<Brief>(() => {
    const { name, client, location, type, style, needs, targetBudget } = project
    return { name, client, location, type, style, needs, targetBudget, discipline: disciplineOf(project) }
  })
  const change = (patch: Partial<Brief>) => setBrief((b) => ({ ...b, ...patch }))
  return (
    <Dialog variant="side" title="Edit brief" onClose={onClose}>
      <div className="space-y-4 overflow-y-auto p-1">
        <DisciplineField brief={brief} onChange={change} />
        <ClientFields brief={brief} onChange={change} />
        <NeedsFields brief={brief} onChange={change} />
        <BudgetField brief={brief} onChange={change} />
        <Button variant="accent" singleFlight className="w-full" onClick={async () => {
          const result = await act(() => projects.updateBrief(project.id, brief), 'Brief saved')
          if (result) onSaved(result.value)
        }}>Save brief</Button>
      </div>
    </Dialog>
  )
}

function TeamDialog({ project, onClose, onSaved }: { project: Project; onClose: () => void; onSaved: (p: Project) => void }) {
  const { projects } = useServices()
  const act = useAction()
  const [team, setTeam] = useState(project.team ?? [])
  return (
    <Dialog title="Project team" onClose={onClose}>
      <TeamPicker discipline={disciplineOf(project)} team={team} onChange={setTeam} />
      <Button variant="accent" singleFlight className="mt-4 w-full" onClick={async () => {
        const result = await act(() => projects.updateTeam(project.id, team), 'Team saved')
        if (result) onSaved(result.value)
      }}>Save team</Button>
    </Dialog>
  )
}

function Contracts({ project }: { project: Project }) {
  const navigate = useNavigate()
  const { data } = useFinance()
  const [draft, setDraft] = useState<Contract | null>(null)
  if (!data) return null
  const mine = data.finance.contracts.filter((c) => c.projectId === project.id)
  return (
    <Card>
      <CardHeader title="Contracts" action={<Button size="sm" onClick={() => setDraft(draftContract(project, data.today, () => newId('ktr')))}><Plus aria-hidden className="size-3.5" />Contract</Button>} />
      {mine.length === 0 ? <p className="text-sm text-muted">No contracts yet. One project can have several, such as interior and electrical.</p> : (
        <ul className="divide-y divide-line">
          {mine.map((c) => {
            const summary = contractSummary(c, data.finance)
            return (
              <li key={c.id}>
                <Link to={`/contracts/${c.id}`} className="-mx-2 block rounded-xl px-2 py-2.5 hover:bg-raised">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">{c.title} <ContractTag status={summary.status} /></span>
                  <span className="mt-0.5 block text-xs text-muted tabular">{c.number}, {rupiahShort(c.value)}, received {rupiahShort(summary.paid)}, {summary.done} of {plural(c.milestones.length, 'milestone')}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {draft && <ContractForm contract={draft} finance={data.finance} projects={data.projects} onClose={() => setDraft(null)} onSaved={(c) => navigate(`/contracts/${c.id}`)} />}
    </Card>
  )
}

type Ask = { kind: 'delete' } | { kind: 'plan' } | { kind: 'team' } | { kind: 'edit' } | { kind: 'restore'; revision: Revision }

export function ProjectPage() {
  const { id = '' } = useParams()
  const { projects, catalog } = useServices()
  const navigate = useNavigate()
  const act = useAction()
  const owner = useIsOwner()
  const { data, error, reload, setData } = useResource(`project-${id}`, async () => {
    const [project, prices] = await Promise.all([projects.get(id), catalog.get()])
    return { project, prices }
  })
  const [ask, setAsk] = useState<Ask | null>(null)
  if (error) return <ErrorState error={error} onRetry={reload} action={<Link className={buttonStyles({ size: 'sm' })} to="/projects">Go to projects</Link>} />
  if (!data) return <CardSkeleton lines={6} />

  const { project, prices } = data
  const show = (next: Project) => setData({ project: next, prices })
  const live = estimate(project.design, prices, project.rates)
  const newest = project.revisions.at(-1)
  const unsaved = newest ? compareEstimates(newest.estimate, live) : null
  const rooms = project.design.floors.flatMap((f) => analyzeFloor(f).rooms.map((r) => ({ room: r, floor: f.name })))
  const lastSharedNumber = latestShared(project)?.number ?? 0

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Projects', to: '/projects' }]}
        kicker={`${project.code}, ${project.client}`}
        title={project.name}
        actions={
          <>
            <Button variant="card" onClick={() => setAsk({ kind: 'plan' })}><FileUp aria-hidden className="size-4" />Import plan</Button>
            <Link to={`/projects/${id}/bim`} className={buttonStyles({ variant: 'card' })}><Boxes aria-hidden className="size-4" />BIM model</Link>
            <Link to={`/projects/${id}/drawings`} className={buttonStyles({ variant: 'card' })}><DraftingCompass aria-hidden className="size-4" />Working drawings</Link>
            <Link to={`/projects/${id}/render`} className={buttonStyles({ variant: 'card' })}><Aperture aria-hidden className="size-4" />3D render</Link>
            <Link to={`/projects/${id}/budget`} className={buttonStyles({ variant: 'card' })}><ReceiptText aria-hidden className="size-4" />Estimate</Link>
            <Link to={`/projects/${id}/studio`} className={buttonStyles({ variant: 'accent' })}><PencilRuler aria-hidden className="size-4" />Open studio</Link>
          </>
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <section data-motion="rise" className="relative isolate overflow-hidden rounded-hero bg-ink p-6 text-white shadow-float">
            <span aria-hidden className="absolute -top-20 -right-16 -z-10 size-56 rounded-full bg-accent/30 blur-3xl" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm text-on-ink-muted">Current design estimate, including VAT</h2>
              <StageTag stage={stageOf(project)} />
            </div>
            <p className="mt-2 mb-5 font-display text-3xl font-bold tabular sm:text-4xl">{rupiah(live.total)}</p>
            <BudgetMeter onInk total={live.total} target={project.targetBudget} />
          </section>

          <Card>
            <CardHeader title="Revisions" action={newest && <Link to={`/projects/${id}/versions`} className={buttonStyles({ size: 'sm' })}><History aria-hidden className="size-3.5" />Compare versions</Link>} />
            {unsaved && unsaved.changes.length > 0 && (
              <Link to={`/projects/${id}/versions?from=${newest!.id}&to=${LIVE}`} className="mb-4 flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl bg-warning-soft p-3 text-left text-sm hover:opacity-90">
                <span><strong>{plural(unsaved.changes.length, 'cost line')} changed</strong> since revision {newest!.number}. Save a new revision in the studio.</span>
                <span className="font-semibold tabular">{signedRupiah(unsaved.totalDelta)}</span>
              </Link>
            )}
            {project.revisions.length === 0 ? (
              <EmptyState title="No revisions yet" action={<Link to={`/projects/${id}/studio`} className={buttonStyles({ variant: 'accent' })}>Open studio</Link>}>Save a revision in the studio to lock the design and its price.</EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {project.revisions.toReversed().map((r) => (
                  <li key={r.id} data-motion="row" className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">Revision {r.number} <RevisionTag status={r.status} /></p>
                        <p className="mt-0.5 text-xs text-muted">{date(r.createdAt)}{r.note && `, ${r.note}`}</p>
                      </div>
                      <p className="text-sm font-semibold tabular">{rupiah(r.estimate.total)}</p>
                    </div>
                    {r.decision && <p className="mt-2 rounded-xl bg-raised px-3 py-2 text-sm text-body"><strong>{r.decision.by}:</strong> {r.decision.note || 'Approved without notes.'}</p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {r.status === 'saved' && r.number > lastSharedNumber && (
                        <Button size="sm" variant="accent" singleFlight onClick={async () => {
                          const result = await act(() => projects.sendRevision(id, r.id), { title: `Revision ${r.number} is ready for review`, description: 'Open the client page to present it.' })
                          if (result) show(result.value)
                        }}><Send aria-hidden className="size-3.5" />Send to client</Button>
                      )}
                      {r.status !== 'saved' && <Link to={`/review/${id}/${r.id}`} className={buttonStyles({ size: 'sm', variant: r.status === 'sent' ? 'ink' : 'soft' })}><ExternalLink aria-hidden className="size-3.5" />Client page</Link>}
                      <Link to={`/projects/${id}/quotation/${r.id}`} className={buttonStyles({ size: 'sm' })}><Printer aria-hidden className="size-3.5" />Quotation</Link>
                      <Link to={`/projects/${id}/drawings?rev=${r.id}&sheet=all`} className={buttonStyles({ size: 'sm' })}><DraftingCompass aria-hidden className="size-3.5" />Working drawings</Link>
                      <Link to={`/projects/${id}/versions?to=${r.id}`} className={buttonStyles({ size: 'sm' })}><History aria-hidden className="size-3.5" />Versions</Link>
                      <Button size="sm" variant="ghost" onClick={() => setAsk({ kind: 'restore', revision: r })}><RotateCcw aria-hidden className="size-3.5" />Restore</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          {owner && <Contracts project={project} />}
          <Card>
            <CardHeader title="Changelog" action={<Link to={`/projects/${id}/versions?view=log`} className={buttonStyles({ size: 'sm' })}><History aria-hidden className="size-3.5" />All</Link>} />
            <LogList entries={historyOf(project, owner).slice(0, 5)} projectId={id} />
          </Card>
          <Card>
            <CardHeader title="Stages" />
            <Steps label="Project stages" steps={lifecycle(project, live)} />
          </Card>
          <Card>
            <CardHeader title="Brief" action={<Button size="sm" onClick={() => setAsk({ kind: 'edit' })}>Edit</Button>} />
            <dl className="grid grid-cols-2 gap-4 text-sm">
              {[['Project type', DISCIPLINE[disciplineOf(project)]], ['Location', project.location], ['Property type', project.type], ['Style', project.style], ['Target', rupiahShort(project.targetBudget)]].map(([k, v]) => (
                <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{v || 'Not filled in'}</dd></div>
              ))}
              <div className="col-span-2"><dt className="text-xs text-muted">Room needs</dt><dd>{project.needs || 'Not filled in'}</dd></div>
            </dl>
          </Card>
          <Card>
            <CardHeader title="Team" action={<Button size="sm" onClick={() => setAsk({ kind: 'team' })}>Manage</Button>} />
            <TeamList team={project.team ?? []} discipline={disciplineOf(project)} />
          </Card>
          {rooms.length > 0 && (
            <Card>
              <CardHeader title="Rooms" />
              <ul className="divide-y divide-line text-sm">
                {rooms.map(({ room, floor }) => (
                  <li key={room.settings.id}>
                    <Link to={`/projects/${id}/studio?room=${room.settings.id}`} className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-xl px-2 hover:bg-raised">
                      <span className="truncate">{room.settings.name}{project.design.floors.length > 1 && <span className="text-muted">, {floor}</span>}</span>
                      <span className="shrink-0 font-semibold tabular">{squareMeters(room.areaM2)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Button variant="ghost" onClick={() => setAsk({ kind: 'delete' })}><Trash2 aria-hidden className="size-4" />Delete project</Button>
        </div>
      </div>

      {ask?.kind === 'edit' && <EditBrief project={project} onClose={() => setAsk(null)} onSaved={(p) => {
        show(p)
        setAsk(null)
      }} />}
      {ask?.kind === 'plan' && <PlanImport project={project} onClose={() => setAsk(null)} />}
      {ask?.kind === 'team' && <TeamDialog project={project} onClose={() => setAsk(null)} onSaved={(p) => {
        show(p)
        setAsk(null)
      }} />}
      {ask?.kind === 'restore' && <RestoreDialog project={project} revision={ask.revision} onClose={() => setAsk(null)} onRestored={(p) => {
        show(p)
        setAsk(null)
      }} />}
      {ask?.kind === 'delete' && (
        <Dialog title={`Delete ${project.name}?`} description={`The design and ${plural(project.revisions.length, 'revision')} will be deleted from this browser for good.`} onClose={() => setAsk(null)}>
          <Button variant="danger" singleFlight onClick={async () => {
            const result = await act(() => projects.remove(id), `${project.name} deleted`)
            if (result) await navigate('/projects', { replace: true })
          }}>Delete for good</Button>
        </Dialog>
      )}
    </>
  )
}
