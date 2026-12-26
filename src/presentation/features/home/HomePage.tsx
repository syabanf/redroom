import type { ReactNode } from 'react'
import { ArrowRight, CalendarClock, CircleAlert, Clock, PencilRuler, ReceiptText, ScrollText, Wallet } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { addDays } from '@/lib/day'
import { cn } from '@/lib/cn'
import { date, percent, rupiah, rupiahShort, plural } from '@/lib/format'
import { COST_GROUPS, GROUP_LABEL } from '@/domain/estimate'
import { financeAlerts, financeReport, type Alert } from '@/domain/finance'
import { usedBy } from '@/domain/master'
import { DISCIPLINE, disciplineOf, latestShared, STAGE_LABEL, STAGES, type Discipline } from '@/domain/project'
import { useIsOwner } from '../../hooks/useAccount'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { BudgetMeter } from '../../ui/BudgetMeter'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Select } from '../../ui/Field'
import { DisciplineFilter } from '../../ui/DisciplineFilter'
import { CountUp } from '../../ui/Motion'
import { PageHeader } from '../../ui/PageHeader'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { MonthBars } from '../finance/MonthBars'
import { useFinance } from '../finance/useFinance'
import { StageTag } from '../projects/StageTag'
import { usePortfolio, type PortfolioRow } from '../projects/usePortfolio'

interface Action {
  key: string
  to: string
  icon: ReactNode
  title: string
  hint: string
}

/** What the designer has to do next, in order of urgency. */
function designActions(rows: readonly PortfolioRow[]) {
  return rows.flatMap(({ project, estimate, stage }): Action[] => {
    const shared = latestShared(project)
    const base = `/projects/${project.id}`
    if (stage === 'revise') return [{ key: project.id, to: `${base}/studio`, icon: <PencilRuler className="size-4" />, title: `Revise the design for ${project.name}`, hint: shared?.decision?.note ?? '' }]
    if (stage === 'review') return [{ key: project.id, to: `/review/${project.id}/${shared!.id}`, icon: <Clock className="size-4" />, title: `${project.name} is waiting for the client`, hint: `Revision ${shared!.number} sent to ${project.client}` }]
    if (stage === 'brief') return [{ key: project.id, to: `${base}/studio`, icon: <ScrollText className="size-4" />, title: `Start the plan for ${project.name}`, hint: 'Import a plan or draw the first wall' }]
    if (stage === 'design' && estimate.total > project.targetBudget) return [{ key: project.id, to: `${base}/budget`, icon: <CircleAlert className="size-4" />, title: `${project.name} is over budget`, hint: `${rupiahShort(estimate.total - project.targetBudget)} over` }]
    return []
  })
}

const ALERT_ICON: Record<Alert['kind'], ReactNode> = { claim: <Wallet className="size-4" />, overdue: <CircleAlert className="size-4" />, bill: <ReceiptText className="size-4" />, late: <CalendarClock className="size-4" /> }
const moneyAction = (a: Alert, i: number): Action => ({ key: `${a.kind}-${i}`, to: a.invoiceId ? `/invoices/${a.invoiceId}` : `/contracts/${a.contractId}`, icon: ALERT_ICON[a.kind], title: a.title, hint: [a.amount && rupiahShort(a.amount), a.hint].filter(Boolean).join(', ') })

interface Bar {
  key: string
  label: string
  value: number
  text: string
  to?: string
}

/** Ranked bars. The longest is dark, the rest are grey context. */
function BarList({ bars, empty }: { bars: readonly Bar[]; empty: string }) {
  const top = Math.max(...bars.map((b) => b.value), 0)
  if (top === 0) return <p className="text-sm text-muted">{empty}</p>
  return (
    <ul className="space-y-1">
      {bars.map((b) => {
        const body = (
          <>
            <span className="mb-1.5 flex justify-between gap-3 text-sm"><span className="truncate">{b.label}</span><span className="shrink-0 font-semibold tabular">{b.text}</span></span>
            <span className="block h-1.5 rounded-full bg-raised"><span className={cn('block h-full rounded-full', b.value === top ? 'bg-forest' : 'bg-chart-muted')} style={{ width: `${(b.value / top) * 100}%` }} /></span>
          </>
        )
        return <li key={b.key}>{b.to ? <Link to={b.to} className="-mx-2 block rounded-xl px-2 py-2 hover:bg-raised">{body}</Link> : <div className="py-2">{body}</div>}</li>
      })}
    </ul>
  )
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

/** The state of the whole studio on one page: money, projects, schedule, cost and workload. */
export function HomePage() {
  const portfolio = usePortfolio()
  const { catalog } = useServices()
  const owner = useIsOwner()
  const prices = useResource('home-catalog', catalog.get)
  const money = useFinance()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const error = portfolio.error ?? money.error
  if (error) return <ErrorState error={error} onRetry={() => Promise.all([portfolio.reload(), money.reload()])} />
  if (!portfolio.data || !money.data) return <CardSkeleton lines={6} />

  const { finance, projects, today } = money.data
  const discipline = (params.get('discipline') ?? 'all') as Discipline | 'all'
  const year = params.get('year') ?? today.slice(0, 4)
  const set = (key: string, value: string) => setParams((p) => {
    if (value) p.set(key, value)
    else p.delete(key)
    return p
  }, { replace: true })
  const years = [...new Set([today.slice(0, 4), ...finance.invoices.map((i) => i.issuedAt.slice(0, 4))])].sort().reverse()
  const rows = portfolio.data.filter((r) => discipline === 'all' || disciplineOf(r.project) === discipline)
  const contracts = finance.contracts.filter((c) => discipline === 'all' || c.discipline === discipline)
  const report = financeReport(finance, projects, { year, discipline }, today)
  const live = rows.filter((r) => r.stage !== 'approved' && r.stage !== 'brief')
  const actions = [...(owner ? financeAlerts({ ...finance, contracts }, projects, today).map(moneyAction) : []), ...designActions(rows)]
  const agenda = contracts
    .filter((c) => c.status === 'active')
    .flatMap((contract) => contract.milestones.filter((m) => !m.doneAt && m.due <= addDays(today, 45)).map((milestone) => ({ contract, milestone })))
    .sort((a, b) => a.milestone.due.localeCompare(b.milestone.due))
  const lines = rows.flatMap((r) => r.estimate.lines)
  const cost = sum(lines.map((l) => l.cost))
  const suppliers = [...new Set(lines.map((l) => l.supplier))].map((name) => ({ name, cost: sum(lines.filter((l) => l.supplier === name).map((l) => l.cost)) })).sort((a, b) => b.cost - a.cost).slice(0, 6)
  const people = [...new Set(rows.flatMap((r) => r.project.team ?? []))].map((name) => ({ name, count: rows.filter((r) => r.project.team?.includes(name)).length })).sort((a, b) => b.count - a.count).slice(0, 6)
  const scope = discipline === 'all' ? '' : `&discipline=${discipline}`
  const waiting = rows.filter((r) => r.stage === 'review').length
  const tiles: [string, string, string, string][] = [
    ...(owner ? [
    ['Unpaid', rupiahShort(report.open), report.overdue ? `${rupiahShort(report.overdue)} overdue` : 'Nothing is late', `/finance?tab=invoices&status=open${scope}`],
    ['Not invoiced yet', rupiahShort(report.unbilled), 'Remaining value of active contracts', `/finance?tab=contracts&status=active${scope}`],
    ] : [
      ['Waiting for client', String(waiting), 'Revisions without an answer', `/projects?stage=review${scope}`],
    ]) as [string, string, string, string][],
    ['Value of active designs', rupiahShort(sum(live.map((r) => r.estimate.subtotal))), owner ? `Estimated margin ${rupiahShort(sum(live.map((r) => r.estimate.margin)))}` : 'Before VAT', `/projects?stage=active${scope}`],
    ['Area in progress', `${Math.round(sum(rows.map((r) => r.estimate.areaM2))).toLocaleString('en-GB')} m²`, plural(rows.length, 'project'), `/projects?${scope.slice(1)}`],
  ]

  return (
    <div className="space-y-4">
      <PageHeader kicker="Dashboard" title="Home" />
      <div className="flex flex-wrap items-center gap-3">
        <DisciplineFilter value={discipline === 'all' ? '' : discipline} onChange={(d) => set('discipline', d)} />
        {owner && <Select tone="card" aria-label="Year" value={year} onChange={(e) => set('year', e.target.value)} options={years.map((value) => ({ value, label: value }))} />}
      </div>

      <div className={cn('grid grid-cols-1 gap-4', owner && 'xl:grid-cols-[1.7fr_1fr]')}>
        {owner && <Card>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm text-muted">Money in {year}</h2>
              <p className="font-display text-4xl font-bold tabular" title={rupiah(report.received)}><CountUp value={report.received} format={rupiahShort} /></p>
              <p className="text-xs text-muted tabular">{rupiah(report.beforeTax)} before VAT, invoiced {rupiahShort(report.billed)}</p>
            </div>
            <Link to={`/finance?year=${year}${scope}`} className={buttonStyles({ size: 'sm' })}>Income report</Link>
          </div>
          <MonthBars points={report.months} selected={null} onSelect={(month) => navigate(`/finance?year=${year}&month=${month}${scope}`)} />
        </Card>}
        <section data-motion="rise" className="relative isolate flex flex-col overflow-hidden rounded-hero bg-ink p-5 text-white shadow-float">
          <span aria-hidden className="absolute -top-20 -right-16 -z-10 size-56 rounded-full bg-accent/30 blur-3xl" />
          <h2 className="mb-3 text-sm text-on-ink-muted">Today, {date(today)}</h2>
          <ul className={cn('grid flex-1 grid-cols-2 gap-3', !owner && 'sm:grid-cols-3')}>
            {tiles.map(([label, value, hint, to]) => (
              <li key={label}><Link to={to} className="block h-full rounded-2xl bg-white/5 p-3.5 hover:bg-white/10"><span className="block text-xs text-on-ink-muted">{label}</span><span className="mt-0.5 block font-display text-2xl font-bold tabular">{value}</span><span className="block text-xs text-on-ink-muted">{hint}</span></Link></li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="To do" action={<span className="text-xs text-muted tabular">{plural(actions.length, 'item')}</span>} className="mb-2" />
          {actions.length === 0 ? (
            <p className="rounded-2xl bg-success-soft p-4 text-sm font-medium text-success">Every project and bill has been followed up.</p>
          ) : (
            <ul className="-mx-2 max-h-96 overflow-y-auto">
              {actions.map((a) => (
                <li key={a.key} data-motion="row">
                  <Link to={a.to} className="flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2 hover:bg-raised">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-text">{a.icon}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{a.title}</span><span className="block truncate text-xs text-muted">{a.hint}</span></span>
                    <ArrowRight aria-hidden className="size-4 shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Milestones in the next 45 days" className="mb-2" />
          {agenda.length === 0 ? <p className="text-sm text-muted">No milestones fall in the next 45 days.</p> : (
            <ul className="-mx-2 max-h-96 overflow-y-auto">
              {agenda.map(({ contract, milestone }) => (
                <li key={milestone.id}>
                  <Link to={owner ? `/contracts/${contract.id}` : `/projects/${contract.projectId}`} className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-2 py-2 hover:bg-raised">
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{milestone.name}</span><span className="block truncate text-xs text-muted">{contract.title}, {projects.find((p) => p.id === contract.projectId)?.client}</span></span>
                    <span className={cn('text-right text-xs font-semibold tabular', milestone.due < today ? 'text-danger' : 'text-muted')}>{date(milestone.due)}{milestone.due < today && <span className="block">Late</span>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Estimate against client target" action={<Link to="/projects" className={buttonStyles({ size: 'sm' })}>All projects</Link>} />
        {rows.length === 0 ? (
          <EmptyState title={discipline === 'all' ? 'No projects yet' : `No ${DISCIPLINE[discipline].toLowerCase()} projects yet`} action={<Link to="/projects/new" className={buttonStyles({ variant: 'accent' })}>Create project</Link>}>The new project wizard asks for the type of work, client, budget and floor plan.</EmptyState>
        ) : (
          <ul className="grid gap-x-8 lg:grid-cols-2">
            {rows.slice(0, 8).map(({ project, estimate, stage }) => (
              <li key={project.id} data-motion="row" className="border-b border-line">
                <Link to={`/projects/${project.id}`} className="-mx-2 grid items-center gap-x-6 gap-y-2 rounded-xl px-2 py-3 hover:bg-raised sm:grid-cols-[1fr_13rem]">
                  <span className="min-w-0"><span className="flex flex-wrap items-center gap-2 text-sm font-semibold">{project.name} <StageTag stage={stage} /></span><span className="mt-0.5 block truncate text-xs text-muted">{project.client}, {DISCIPLINE[disciplineOf(project)]}</span></span>
                  {estimate.total > 0 ? <BudgetMeter total={estimate.total} target={project.targetBudget} /> : <span className="text-xs text-muted">Target {rupiahShort(project.targetBudget)}, no estimate yet</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className={cn('grid grid-cols-1 gap-4 md:grid-cols-2', owner && 'xl:grid-cols-4')}>
        <Card>
          <CardHeader title="Project stages" className="mb-2" />
          <BarList empty="No projects yet." bars={STAGES.map((stage) => {
            const count = rows.filter((r) => r.stage === stage).length
            return { key: stage, label: STAGE_LABEL[stage], value: count, text: String(count), to: `/projects?stage=${stage}${scope}` }
          })} />
        </Card>
        {owner && <><Card>
          <CardHeader title="Cost by group" className="mb-2" />
          <BarList empty="No estimates yet." bars={COST_GROUPS.map((group) => {
            const value = sum(lines.filter((l) => l.group === group).map((l) => l.cost))
            return { key: group, label: GROUP_LABEL[group], value, text: cost ? percent(value / cost) : '0%' }
          }).sort((a, b) => b.value - a.value)} />
        </Card>
        <Card>
          <CardHeader title="Spending by supplier" className="mb-2" />
          <BarList empty="No estimates yet." bars={suppliers.map((s) => {
            // The studio's own teams have no items in the catalog, so their bars lead nowhere.
            const view = prices.data && usedBy('suppliers', s.name, [], prices.data)[0]?.view
            return { key: s.name, label: s.name, value: s.cost, text: rupiahShort(s.cost), to: view ? `/catalog?view=${view}&q=${encodeURIComponent(s.name)}` : undefined }
          })} />
        </Card></>}
        <Card>
          <CardHeader title="Team workload" className="mb-2" />
          <BarList empty="No one is assigned yet. Set the team on the project page." bars={people.map((p) => ({ key: p.name, label: p.name, value: p.count, text: plural(p.count, 'project'), to: owner ? `/master?kind=employees&q=${encodeURIComponent(p.name)}` : undefined }))} />
        </Card>
      </div>
    </div>
  )
}
