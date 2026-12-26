import { useState } from 'react'
import { Download, PencilRuler, Search } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { toCsv } from '@/lib/csv'
import { cn } from '@/lib/cn'
import { number, percent, rupiah, rupiahShort, signedRupiah, plural } from '@/lib/format'
import { SHEET, type SheetLayout } from '@/domain/cabinet'
import { compareEstimates, COST_GROUPS, estimate, GROUP_LABEL, planProduction, type CostGroup, type Estimate, type Production } from '@/domain/estimate'
import { approvedRevision, type Project } from '@/domain/project'
import { useIsOwner } from '../../hooks/useAccount'
import { useAction } from '../../hooks/useAction'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { BudgetMeter } from '../../ui/BudgetMeter'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { download, fileName } from '../../ui/download'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { ImpactList } from '../../ui/ImpactList'
import { NumberField } from '../../ui/Labeled'
import { PageHeader } from '../../ui/PageHeader'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'

type View = 'lines' | 'orders' | 'workshop'
const TH = 'h-10 px-3 text-left text-xs font-semibold tracking-wide text-muted uppercase'
const TD = 'px-3 py-3 align-top'

function Lines({ budget, project }: { budget: Estimate; project: Project }) {
  const owner = useIsOwner()
  const [params, setParams] = useSearchParams()
  const group = (params.get('group') ?? 'all') as CostGroup | 'all'
  const query = params.get('q') ?? ''
  const set = (key: string, value: string) => setParams((p) => {
    if (value) p.set(key, value)
    else p.delete(key)
    return p
  }, { replace: true })
  const found = budget.lines.filter((l) => `${l.name} ${l.note} ${l.supplier}`.toLowerCase().includes(query.trim().toLowerCase()))
  const rows = found.filter((l) => group === 'all' || l.group === group)
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterChips label="Group" value={group} onChange={(v) => set('group', v === 'all' ? '' : v)} options={[{ value: 'all' as const, label: 'All', count: found.length }, ...COST_GROUPS.map((value) => ({ value, label: GROUP_LABEL[value], count: found.filter((l) => l.group === value).length }))]} />
        <Input className="w-full lg:ml-auto lg:w-64" aria-label="Search lines" placeholder="Search work, supplier" icon={<Search aria-hidden className="size-4" />} value={query} onChange={(e) => set('q', e.target.value)} />
        <Button size="sm" onClick={() => download(`${fileName(project.code, 'estimate')}.csv`, toCsv([['Group', 'Work', 'Annotations', 'Volume', 'Unit', ...(owner ? ['Material per unit', 'Labor per unit', 'Cost'] : []), 'Client price'], ...rows.map((l) => [GROUP_LABEL[l.group], l.name, l.note, l.qty, l.unit, ...(owner ? [l.material, l.labor, l.cost] : []), l.price])]))}><Download aria-hidden className="size-3.5" />CSV</Button>
      </div>
      {rows.length === 0 ? <EmptyState title="No matching lines" action={<Button size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} /> : (
        <>
          <ul className="divide-y divide-line md:hidden">
            {rows.map((l) => (
              <li key={l.key} className="flex justify-between gap-3 py-3 text-sm">
                <span className="min-w-0"><span className="block font-medium">{l.name}</span><span className="block text-xs text-muted">{number(l.qty)} {l.unit}{l.note && `, ${l.note}`}</span></span>
                <span className="shrink-0 text-right"><span className="block font-semibold tabular">{rupiah(l.price)}</span>{owner && <span className="block text-xs text-muted tabular">cost {rupiahShort(l.cost)}</span>}</span>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line"><th className={TH}>Work</th><th className={cn(TH, 'text-right')}>Volume</th>{owner && ['Material', 'Labor', 'Cost'].map((name) => <th key={name} className={cn(TH, 'text-right')}>{name}</th>)}<th className={cn(TH, 'text-right')}>Client price</th></tr></thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.key} data-motion="row" className="border-b border-line last:border-0 hover:bg-raised">
                    <td className={TD}><span className="block font-medium">{l.name}</span><span className="block text-xs text-muted">{l.note}</span></td>
                    <td className={cn(TD, 'text-right whitespace-nowrap tabular')}>{number(l.qty)} {l.unit}</td>
                    {owner && ([['material', l.material], ['labor', l.labor], ['cost', l.cost]] as const).map(([key, value]) => <td key={key} className={cn(TD, 'text-right whitespace-nowrap tabular')}>{rupiah(value)}</td>)}
                    <td className={cn(TD, 'text-right font-semibold whitespace-nowrap tabular')}>{rupiah(l.price)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="border-t border-line-strong font-semibold"><td className={TD} colSpan={owner ? 4 : 2}>{plural(rows.length, 'row')}</td>{owner && <td className={cn(TD, 'text-right whitespace-nowrap tabular')}>{rupiah(rows.reduce((s, l) => s + l.cost, 0))}</td>}<td className={cn(TD, 'text-right whitespace-nowrap tabular')}>{rupiah(rows.reduce((s, l) => s + l.price, 0))}</td></tr></tfoot>
            </table>
          </div>
        </>
      )}
    </Card>
  )
}

/** Everything to buy, by supplier, slowest delivery first. */
function Orders({ budget, project }: { budget: Estimate; project: Project }) {
  const owner = useIsOwner()
  const suppliers = [...new Set(budget.lines.map((l) => l.supplier))]
    .map((name) => {
      const lines = budget.lines.filter((l) => l.supplier === name)
      return { name, lines, cost: lines.reduce((s, l) => s + Math.round(l.qty * l.material), 0), lead: Math.max(...lines.map((l) => l.leadDays)) }
    })
    .sort((a, b) => b.lead - a.lead || b.cost - a.cost)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Suppliers with the longest lead time are at the top. Order from them first.</p>
        <Button size="sm" variant="card" onClick={() => download(`${fileName(project.code, 'shopping-list')}.csv`, toCsv([['Supplier', 'Item', 'Notes', 'Quantity', 'Unit', ...(owner ? ['Unit price', 'Total'] : []), 'Lead time (days)'], ...suppliers.flatMap((s) => s.lines.map((l) => [s.name, l.name, l.note, l.qty, l.unit, ...(owner ? [l.material, Math.round(l.qty * l.material)] : []), l.leadDays]))]))}><Download aria-hidden className="size-3.5" />CSV</Button>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {suppliers.map((s) => (
          <Card key={s.name}>
            <CardHeader title={s.name} className="mb-2" action={<span className="text-right text-sm">{owner && <strong className="block tabular">{rupiah(s.cost)}</strong>}<span className="text-xs text-muted">{plural(s.lead, 'day')}</span></span>} />
            <ul className="divide-y divide-line text-sm">
              {s.lines.map((l) => <li key={l.key} className="flex justify-between gap-3 py-2"><span className="min-w-0 truncate">{l.name}</span><span className="shrink-0 text-muted tabular">{number(l.qty)} {l.unit}</span></li>)}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  )
}

function SheetDrawing({ sheet, index }: { sheet: SheetLayout; index: number }) {
  return (
    <figure>
      <svg viewBox={`-10 -10 ${SHEET.length + 20} ${SHEET.width + 20}`} role="img" aria-label={`Sheet ${index + 1}, ${percent(sheet.used)} used`} className="w-full rounded-lg bg-raised">
        <rect width={SHEET.length} height={SHEET.width} className="fill-card stroke-line-strong" strokeWidth={8} />
        {sheet.pieces.map((p, i) => (
          <g key={i}>
            <title>{p.label} {p.length} × {p.width} mm</title>
            <rect x={p.x} y={p.y} width={p.length} height={p.width} className="fill-warning-soft stroke-warning" strokeWidth={4} />
            {p.length > 380 && p.width > 90 && <text x={p.x + 18} y={p.y + p.width / 2} dominantBaseline="central" fontSize={Math.min(54, p.width * 0.5)} className="fill-fg">{p.length > 900 ? `${p.label} ` : ''}{p.length}×{p.width}</text>}
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 text-xs text-muted tabular">Sheet {index + 1}, used {percent(sheet.used)}</figcaption>
    </figure>
  )
}

function Workshop({ production, project }: { production: Production; project: Project }) {
  if (production.cabinets.length === 0) return <Card><EmptyState title="No custom furniture yet" action={<Link to={`/projects/${project.id}/studio`} className={buttonStyles({ variant: 'accent' })}>Open studio</Link>}>Place cabinets from the Custom panel to get a cutting list.</EmptyState></Card>
  const rows = production.cabinets.flatMap(({ item, build }) => build.parts.map((p) => [item.name, p.name, p.stock === 'back' ? 'Plywood 6 mm' : 'Main board', p.qty, p.length, p.width, p.edgeMm] as const))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted tabular">{plural(production.cabinets.length, 'unit')}, {plural(production.stocks.reduce((s, x) => s + x.sheets.length, 0), 'board')}, {number(production.hours)} workshop hours.</p>
        <Button size="sm" variant="card" onClick={() => download(`${fileName(project.code, 'cutting-list')}.csv`, toCsv([['Unit', 'Part', 'Material', 'Quantity', 'Length (mm)', 'Width (mm)', 'Edging per piece (mm)'], ...rows]))}><Download aria-hidden className="size-3.5" />Cutting list CSV</Button>
      </div>
      {production.stocks.map((stock) => (
        <Card key={stock.label}>
          <CardHeader title={`${stock.label}, ${plural(stock.sheets.length, 'sheet')}`} action={<span className="text-xs text-muted">{number(SHEET.length)} × {number(SHEET.width)} mm</span>} />
          {stock.oversize.length > 0 && <p className="mb-3 rounded-xl bg-warning-soft p-3 text-sm text-warning">Larger than one sheet: {stock.oversize.join(', ')}.</p>}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{stock.sheets.map((s, i) => <SheetDrawing key={i} sheet={s} index={i} />)}</div>
        </Card>
      ))}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {production.cabinets.map(({ item, build }) => (
          <Card key={item.id}>
            <CardHeader title={item.name} action={<span className="text-sm font-semibold tabular">{rupiah(build.cost.total)}</span>} />
            <p className="-mt-3 mb-3 text-xs text-muted tabular">{item.w} × {item.d} × {item.h} mm, {number(build.hours)} hours</p>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-muted"><th className="py-2 font-semibold">Part</th><th className="py-2 text-right font-semibold">Quantity</th><th className="py-2 text-right font-semibold">Size mm</th></tr></thead>
              <tbody>{build.parts.map((p) => <tr key={`${p.name}-${p.length}-${p.width}`} className="border-b border-line"><td className="py-1.5">{p.name}</td><td className="py-1.5 text-right tabular">{p.qty}</td><td className="py-1.5 text-right tabular">{p.length} × {p.width}</td></tr>)}</tbody>
            </table>
            <ul className="mt-3 space-y-1 text-sm text-muted">{build.hardware.map((h) => <li key={h.name} className="flex justify-between gap-3"><span>{h.name}</span><span className="tabular">{number(h.qty)} {h.unit}</span></li>)}</ul>
          </Card>
        ))}
      </div>
    </div>
  )
}

export function BudgetPage() {
  const { id = '' } = useParams()
  const { projects, catalog } = useServices()
  const act = useAction()
  const owner = useIsOwner()
  const [params, setParams] = useSearchParams()
  const [showChanges, setShowChanges] = useState(false)
  const { data, error, reload, setData } = useResource(`budget-${id}`, async () => {
    const [project, prices] = await Promise.all([projects.get(id), catalog.get()])
    return { project, prices }
  })
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <CardSkeleton lines={8} />
  const { project, prices } = data
  const budget = estimate(project.design, prices, project.rates)
  const view = (params.get('view') ?? 'lines') as View
  const approved = approvedRevision(project)
  const order = approved && compareEstimates(approved.estimate, budget)
  const setRate = async (rates: Project['rates']) => {
    const result = await act(() => projects.updateRates(id, rates), 'Calculation updated')
    if (result) setData({ project: result.value, prices })
  }
  const crumbs = [{ label: 'Projects', to: '/projects' }, { label: project.name, to: `/projects/${id}` }]
  if (budget.lines.length === 0) {
    return (
      <>
        <PageHeader crumbs={crumbs} kicker={project.name} title="Estimate" />
        <Card><EmptyState title="The estimate is empty" action={<Link to={`/projects/${id}/studio`} className={buttonStyles({ variant: 'accent' })}>Open studio</Link>}>Choose room materials or add furniture. The lines fill in by themselves.</EmptyState></Card>
      </>
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader crumbs={crumbs} kicker={project.name} title="Estimate" actions={<Link to={`/projects/${id}/studio`} className={buttonStyles({ variant: 'accent' })}><PencilRuler aria-hidden className="size-4" />Open studio</Link>} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_1fr]">
        <section data-motion="rise" className="relative isolate overflow-hidden rounded-hero bg-ink p-6 text-white shadow-float">
          <span aria-hidden className="absolute -top-20 -right-16 -z-10 size-56 rounded-full bg-accent/30 blur-3xl" />
          <h2 className="text-sm text-on-ink-muted">Client price including VAT</h2>
          <p className="mt-2 mb-5 font-display text-3xl font-bold tabular sm:text-4xl">{rupiah(budget.total)}</p>
          <BudgetMeter onInk total={budget.total} target={project.targetBudget} />
          {owner && <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([['Material', budget.material], ['Labor', budget.labor], ['Overhead', budget.overhead], ['Margin', budget.margin]] as const).map(([k, v]) => <div key={k} className="rounded-2xl bg-white/5 p-3"><dt className="text-xs text-on-ink-muted">{k}</dt><dd className="mt-1 font-bold tabular" title={rupiah(v)}>{rupiahShort(v)}</dd></div>)}
          </dl>}
        </section>
        <Card>
          <CardHeader title={owner ? 'Price calculation' : 'Changes since approval'} />
          {owner && <>
          <div className="grid grid-cols-3 gap-2">
            <NumberField label="Overhead" unit="%" value={project.rates.overhead * 100} onCommit={(v) => setRate({ ...project.rates, overhead: v / 100 })} />
            <NumberField label="Margin" unit="%" value={project.rates.margin * 100} onCommit={(v) => setRate({ ...project.rates, margin: v / 100 })} />
            <NumberField label="VAT" unit="%" value={project.rates.tax * 100} onCommit={(v) => setRate({ ...project.rates, tax: v / 100 })} />
          </div>
          <p className="mt-3 text-xs text-muted">Overhead comes from the direct cost. Margin comes from the selling price. Saved revisions stay as they are.</p>
          </>}
          {!owner && !order && <p className="text-sm text-muted">The client has not approved a revision yet.</p>}
          {order && approved && (
            <div className={cn(owner && 'mt-4 border-t border-line pt-4')}>
              {order.changes.length === 0 ? <p className="text-sm text-muted">Same as revision {approved.number} approved by {approved.decision?.by}.</p> : (
                <>
                  <button type="button" aria-expanded={showChanges} onClick={() => setShowChanges(!showChanges)} className="flex w-full cursor-pointer justify-between gap-3 text-left text-sm"><span><strong>Change order:</strong> {plural(order.changes.length, 'line')} changed since approved revision {approved.number}</span><strong className="shrink-0 tabular">{signedRupiah(order.totalDelta)}</strong></button>
                  {showChanges && <div className="mt-2 max-h-60 overflow-y-auto"><ImpactList impact={order} /></div>}
                </>
              )}
            </div>
          )}
        </Card>
      </div>
      <Tabs label="Estimate sections" value={view} onChange={(v) => setParams(v === 'lines' ? {} : { view: v }, { replace: true })} options={[{ value: 'lines', label: 'Details' }, { value: 'orders', label: 'Shopping list' }, { value: 'workshop', label: 'Production' }]} />
      {view === 'lines' && <Lines budget={budget} project={project} />}
      {view === 'orders' && <Orders budget={budget} project={project} />}
      {view === 'workshop' && <Workshop production={planProduction(project.design, prices)} project={project} />}
    </div>
  )
}
