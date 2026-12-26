import { useState, type ReactNode } from 'react'
import { Download, Plus, Search, Wallet } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toCsv } from '@/lib/csv'
import { newId } from '@/lib/id'
import { date, rupiah, rupiahShort, plural } from '@/lib/format'
import { CONTRACT_LABEL, contractSummary, draftContract, financeReport, INVOICE_LABEL, invoiceStatus, openOf, type Contract, type InvoiceStatus } from '@/domain/finance'
import { DISCIPLINE, type Discipline } from '@/domain/project'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card, CardHeader } from '../../ui/Card'
import { download } from '../../ui/download'
import { Input, Select } from '../../ui/Field'
import { DisciplineFilter } from '../../ui/DisciplineFilter'
import { FilterChips, type FilterOption } from '../../ui/FilterChips'
import { ACTIVE_MARK, ALL_ICON, CONTRACT_MARK, INVOICE_MARK } from '../../ui/icons'
import { PageHeader } from '../../ui/PageHeader'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { ContractForm } from './ContractForm'
import { MonthBars } from './MonthBars'
import { ContractTag, InvoiceTag } from './tags'
import { useFinance, type FinanceData } from './useFinance'

type SetParam = (patch: Record<string, string>) => void
const TABS = [{ value: 'report', label: 'Income' }, { value: 'contracts', label: 'Contracts' }, { value: 'invoices', label: 'Invoices' }] as const
const ROW = '-mx-2 grid items-center gap-x-6 gap-y-1 rounded-xl px-2 py-3 hover:bg-raised'

function Report({ data, params, set }: { data: FinanceData; params: URLSearchParams; set: SetParam }) {
  const { finance, projects, today } = data
  const thisYear = today.slice(0, 4)
  const years = [...new Set([thisYear, ...finance.contracts.map((c) => c.signedAt.slice(0, 4)), ...finance.invoices.map((i) => i.issuedAt.slice(0, 4))])].sort().reverse()
  const year = params.get('year') ?? thisYear
  const discipline = (params.get('discipline') ?? 'all') as Discipline | 'all'
  const month = params.get('month')
  const report = financeReport(finance, projects, { year, discipline }, today)
  const receipts = report.receipts.filter((r) => !month || r.payment.date.startsWith(month))
  const scope = discipline === 'all' ? '' : `&discipline=${discipline}`
  const tiles: [string, number, string][] = [
    [`Invoiced ${year}`, report.billed, `?tab=invoices&status=billed&year=${year}${scope}`],
    ['Unpaid', report.open, `?tab=invoices&status=open${scope}`],
    ['Overdue', report.overdue, `?tab=invoices&status=overdue${scope}`],
    ['Not invoiced yet', report.unbilled, `?tab=contracts&status=active${scope}`],
  ]
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select tone="card" aria-label="Year" value={year} onChange={(e) => set({ year: e.target.value, month: '' })} options={years.map((y) => ({ value: y, label: y }))} />
        <DisciplineFilter value={discipline === 'all' ? '' : discipline} onChange={(d) => set({ discipline: d })} counts={finance.contracts.map((c) => c.discipline)} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.7fr]">
        <section data-motion="rise" className="relative isolate overflow-hidden rounded-hero bg-ink p-6 text-white shadow-float">
          <span aria-hidden className="absolute -top-20 -right-16 -z-10 size-56 rounded-full bg-accent/30 blur-3xl" />
          <h2 className="text-sm text-on-ink-muted">Money in {year}</h2>
          <p className="mt-2 font-display text-4xl font-bold tabular" title={rupiah(report.received)}>{rupiahShort(report.received)}</p>
          <p className="mt-1 text-sm text-on-ink-muted tabular">{rupiah(report.beforeTax)} before VAT</p>
          <ul className="mt-6 grid grid-cols-2 gap-3">
            {tiles.map(([label, value, to]) => (
              <li key={label}><Link to={to} className="block h-full rounded-2xl bg-white/5 p-3 hover:bg-white/10"><span className="block text-xs text-on-ink-muted">{label}</span><span className="mt-1 block text-lg font-bold tabular" title={rupiah(value)}>{rupiahShort(value)}</span></Link></li>
            ))}
          </ul>
        </section>
        <Card>
          <CardHeader title={`By month, ${year}`} />
          <MonthBars points={report.months} selected={month} onSelect={(m) => set({ month: m === month ? '' : m })} />
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {([['By work type', report.byDiscipline], ['By client', report.byClient]] as const).map(([title, rows]) => (
          <Card key={title}>
            <CardHeader title={title} />
            {rows.length === 0 ? <p className="text-sm text-muted">No contracts yet.</p> : (
              <ul className="divide-y divide-line">
                {rows.map((r) => (
                  <li key={r.key}>
                    <Link to={`?tab=contracts&q=${encodeURIComponent(r.key)}`} className={`${ROW} grid-cols-[minmax(0,1fr)_auto]`}>
                      <span className="min-w-0"><span className="block truncate text-sm font-semibold">{r.key}</span><span className="block text-xs text-muted">{plural(r.contracts, 'contract')}, current value {rupiahShort(r.value)}</span></span>
                      <span className="text-right"><span className="block text-sm font-semibold tabular">{rupiah(r.received)}</span><span className="block text-xs text-muted tabular">{r.open ? `${rupiahShort(r.open)} unpaid` : 'nothing overdue'}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader title={month ? `Payments received ${new Date(`${month}-01T00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}` : `Payments received ${year}`} action={
          <span className="flex gap-2">
            {month && <Button size="sm" variant="ghost" onClick={() => set({ month: '' })}>All months</Button>}
            {receipts.length > 0 && <Button size="sm" onClick={() => download(`income-${month ?? year}.csv`, toCsv([['Date', 'Client', 'Project', 'Contract', 'Work', 'Invoice', 'Payment method', 'Amount', 'Before VAT'], ...receipts.map((r) => [r.payment.date, r.project.client, r.project.name, r.contract.number, DISCIPLINE[r.contract.discipline], r.invoice.number, r.payment.method, r.payment.amount, Math.round(r.payment.amount / (1 + r.contract.tax))])]))}><Download aria-hidden className="size-3.5" />CSV</Button>}
          </span>
        } />
        {receipts.length === 0 ? <EmptyState title="No payments in this period" action={<Button size="sm" onClick={() => set({ month: '', discipline: '', year: '' })}>Clear filters</Button>} /> : (
          <ul className="divide-y divide-line">
            {receipts.map((r) => (
              <li key={r.payment.id}>
                <Link to={`/invoices/${r.invoice.id}`} className={`${ROW} grid-cols-[minmax(0,1fr)_auto]`}>
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{r.project.client}</span><span className="block truncate text-xs text-muted">{date(r.payment.date)}, {r.invoice.number}, {r.contract.title}</span></span>
                  <span className="text-sm font-semibold tabular">{rupiah(r.payment.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

/** Search box, chips and rows shared by the contract and invoice lists. */
function ListCard({ params, set, label, chips, disciplines, status, children, empty }: { params: URLSearchParams; set: SetParam; label: string; chips: FilterOption<string>[]; disciplines: Discipline[]; status: string; children: ReactNode[]; empty: ReactNode }) {
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <DisciplineFilter value={params.get('discipline') ?? ''} onChange={(d) => set({ discipline: d })} counts={disciplines} />
        <Input className="w-full lg:ml-auto lg:w-72" aria-label={`Search ${label}`} placeholder="Search number, client, project" icon={<Search aria-hidden className="size-4" />} value={params.get('q') ?? ''} onChange={(e) => set({ q: e.target.value })} />
        <FilterChips look="line" label="Status" value={status} onChange={(v) => set({ status: v === 'all' ? '' : v })} options={chips} />
      </div>
      {children.length ? <ul className="divide-y divide-line">{children}</ul> : empty}
    </Card>
  )
}

const contains = (query: string | null, ...parts: string[]) => parts.join(' ').toLowerCase().includes((query ?? '').trim().toLowerCase())
const chipsOf = <T extends string>(labels: Record<T, string>, marks: Record<T, Pick<FilterOption<T>, 'icon' | 'tone'>>, rows: { status: T }[]) => (Object.keys(labels) as T[]).map((value) => ({ ...marks[value], value: value as string, label: labels[value], count: rows.filter((r) => r.status === value).length }))

function Contracts({ data, params, set, onNew }: { data: FinanceData; params: URLSearchParams; set: SetParam; onNew: () => void }) {
  const { finance, projects } = data
  const status = params.get('status') ?? 'all'
  const discipline = params.get('discipline')
  const searched = finance.contracts.flatMap((contract) => {
    const project = projects.find((p) => p.id === contract.projectId)
    const summary = contractSummary(contract, finance)
    return project && contains(params.get('q'), contract.number, contract.title, project.client, project.name, DISCIPLINE[contract.discipline]) ? [{ contract, project, summary, status: summary.status }] : []
  })
  const found = searched.filter((r) => !discipline || r.contract.discipline === discipline)
  return (
    <ListCard params={params} set={set} label="contracts" status={status} disciplines={searched.map((r) => r.contract.discipline)} chips={[{ value: 'all', label: 'All statuses', icon: ALL_ICON, count: found.length }, ...chipsOf(CONTRACT_LABEL, CONTRACT_MARK, found)]}
      empty={finance.contracts.length ? <EmptyState title="No matching contracts" action={<Button size="sm" onClick={() => set({ status: '', q: '', discipline: '' })}>Clear filters</Button>} /> : <EmptyState title="No contracts yet" action={<Button size="sm" variant="accent" onClick={onNew}>Create contract</Button>} />}>
      {found.filter((r) => status === 'all' || r.status === status).map(({ contract, project, summary }) => (
        <li key={contract.id} data-motion="row">
          <Link to={`/contracts/${contract.id}`} className={`${ROW} md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_12rem]`}>
            <span className="min-w-0"><span className="flex flex-wrap items-center gap-2 text-sm font-semibold">{contract.title} <ContractTag status={summary.status} /></span><span className="block truncate text-xs text-muted">{contract.number}, {project.client}, {DISCIPLINE[contract.discipline]}</span></span>
            <span className="text-xs text-muted">{summary.done} of {plural(contract.milestones.length, 'milestone')}, {plural(contract.terms.length, 'term')}</span>
            <span className="md:text-right"><span className="block text-sm font-semibold tabular">{rupiah(contract.value)}</span><span className="block text-xs text-muted tabular">received {rupiahShort(summary.paid)}</span></span>
          </Link>
        </li>
      ))}
    </ListCard>
  )
}

function Invoices({ data, params, set }: { data: FinanceData; params: URLSearchParams; set: SetParam }) {
  const { finance, projects, today } = data
  const status = params.get('status') ?? 'all'
  const discipline = params.get('discipline')
  const year = params.get('year')
  const searched = finance.invoices.filter((i) => !year || i.issuedAt.startsWith(year)).flatMap((invoice) => {
    const contract = finance.contracts.find((c) => c.id === invoice.contractId)
    const project = projects.find((p) => p.id === contract?.projectId)
    return contract && project && contains(params.get('q'), invoice.number, contract.number, contract.title, project.client, project.name) ? [{ invoice, contract, project, status: invoiceStatus(invoice, today) }] : []
  }).sort((a, b) => b.invoice.issuedAt.localeCompare(a.invoice.issuedAt))
  const found = searched.filter((r) => !discipline || r.contract.discipline === discipline)
  const fits = (s: InvoiceStatus) => status === 'all' || status === s || (status === 'open' && s !== 'paid' && s !== 'void') || (status === 'billed' && s !== 'void')
  return (
    <ListCard params={params} set={set} label="invoices" status={status} disciplines={searched.map((r) => r.contract.discipline)} chips={[{ value: 'all', label: 'All statuses', icon: ALL_ICON, count: found.length }, ...(year ? [{ value: 'billed', label: `Invoiced ${year}`, icon: ALL_ICON, count: found.filter((r) => r.status !== 'void').length }] : []), { value: 'open', label: 'All open', ...ACTIVE_MARK, count: found.filter((r) => openOf(r.invoice) > 0).length }, ...chipsOf(INVOICE_LABEL, INVOICE_MARK, found)]}
      empty={finance.invoices.length ? <EmptyState title="No matching invoices" action={<Button size="sm" onClick={() => set({ status: '', q: '', discipline: '', year: '' })}>Clear filters</Button>} /> : <EmptyState title="No invoices yet">Open a contract, then issue invoices from its terms.</EmptyState>}>
      {found.filter((r) => fits(r.status)).map(({ invoice, contract, project, status: s }) => (
        <li key={invoice.id} data-motion="row">
          <Link to={`/invoices/${invoice.id}`} className={`${ROW} md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_12rem]`}>
            <span className="min-w-0"><span className="flex flex-wrap items-center gap-2 text-sm font-semibold">{invoice.number} <InvoiceTag status={s} />{invoice.claim && <Tag tone="warning">Client says they paid</Tag>}</span><span className="block truncate text-xs text-muted">{project.client}, {contract.title}</span></span>
            <span className="text-xs text-muted">Due {date(invoice.dueAt)}</span>
            <span className="md:text-right"><span className="block text-sm font-semibold tabular">{rupiah(invoice.amount)}</span><span className="block text-xs text-muted tabular">{openOf(invoice) > 0 ? `${rupiahShort(openOf(invoice))} left` : 'nothing left to pay'}</span></span>
          </Link>
        </li>
      ))}
    </ListCard>
  )
}

export function FinancePage() {
  const { data, error, reload } = useFinance()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState<Contract | null>(null)
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <CardSkeleton lines={8} />
  const tab = TABS.find((t) => t.value === params.get('tab'))?.value ?? 'report'
  const set: SetParam = (patch) => setParams((p) => {
    for (const [key, value] of Object.entries(patch)) {
      if (value) p.set(key, value)
      else p.delete(key)
    }
    return p
  }, { replace: true })
  const create = () => setDraft(draftContract(undefined, data.today, () => newId('ktr')))
  return (
    <>
      <PageHeader icon={<Wallet className="size-6" />} kicker={`${plural(data.finance.contracts.length, 'contract')}, ${plural(data.finance.invoices.length, 'invoice')}`} title="Finance" actions={<Button variant="accent" onClick={create}><Plus aria-hidden className="size-4" />Contract</Button>} />
      <Tabs className="mb-4" label="Finance sections" value={tab} onChange={(t) => setParams(t === 'report' ? {} : { tab: t }, { replace: true })} options={TABS} />
      {tab === 'report' && <Report data={data} params={params} set={set} />}
      {tab === 'contracts' && <Contracts data={data} params={params} set={set} onNew={create} />}
      {tab === 'invoices' && <Invoices data={data} params={params} set={set} />}
      {draft && <ContractForm contract={draft} finance={data.finance} projects={data.projects} onClose={() => setDraft(null)} onSaved={(c) => navigate(`/contracts/${c.id}`)} />}
    </>
  )
}
