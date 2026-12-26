import { useState } from 'react'
import { ExternalLink, FileText } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { cn } from '@/lib/cn'
import { date, percent, rupiah, plural } from '@/lib/format'
import { contractSummary, invoiceStatus, liveInvoices, termAmount, termState } from '@/domain/finance'
import { DISCIPLINE } from '@/domain/project'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { PageHeader } from '../../ui/PageHeader'
import { RemoveButton } from '../../ui/RemoveButton'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { ContractForm } from './ContractForm'
import { ContractTag, InvoiceTag } from './tags'
import { useFinance } from './useFinance'

export function ContractPage() {
  const { id } = useParams()
  const { finance: services } = useServices()
  const act = useAction()
  const navigate = useNavigate()
  const { data, error, reload } = useFinance()
  const [editing, setEditing] = useState(false)
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <CardSkeleton lines={8} />
  const { finance, projects, today } = data
  const contract = finance.contracts.find((c) => c.id === id)
  const project = projects.find((p) => p.id === contract?.projectId)
  if (!contract || !project) return <EmptyState title="Contract not found" action={<Link to="/finance?tab=contracts" className={buttonStyles({ size: 'sm' })}>Go to contracts</Link>} />
  const summary = contractSummary(contract, finance)
  const invoices = liveInvoices(finance, contract.id)
  const history = finance.invoices.some((i) => i.contractId === contract.id)
  const change = async (job: () => Promise<void>, done: string) => {
    if (await act(job, done)) await reload()
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Finance', to: '/finance?tab=contracts' }]}
        kicker={`${contract.number}, ${project.client}`}
        title={contract.title}
        actions={
          <>
            <Link to={`/projects/${project.id}`} className={buttonStyles({ variant: 'card' })}><ExternalLink aria-hidden className="size-4" />{project.name}</Link>
            <Button variant="ink" onClick={() => setEditing(true)}>Edit contract</Button>
            {contract.status === 'draft' && <Button variant="accent" singleFlight onClick={() => change(() => services.setStatus(contract.id, 'active'), 'Contract active')}>Activate</Button>}
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <section data-motion="rise" className="relative isolate overflow-hidden rounded-hero bg-ink p-6 text-white shadow-float">
            <span aria-hidden className="absolute -top-20 -right-16 -z-10 size-56 rounded-full bg-accent/30 blur-3xl" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm text-on-ink-muted">Contract value including VAT</h2>
              <ContractTag status={summary.status} />
            </div>
            <p className="mt-2 font-display text-3xl font-bold tabular sm:text-4xl">{rupiah(contract.value)}</p>
            <div className="mt-5 h-1.5 rounded-full bg-white/15"><div className="h-full rounded-full bg-white" style={{ width: `${(summary.paid / contract.value) * 100}%` }} /></div>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[['Received', rupiah(summary.paid)], ['Unpaid', rupiah(summary.open)], ['Not invoiced yet', rupiah(summary.unbilled)], ['Paid', percent(summary.paid / contract.value)]].map(([k, v]) => <div key={k}><dt className="text-xs text-on-ink-muted">{k}</dt><dd className="mt-0.5 text-sm font-semibold tabular">{v}</dd></div>)}
            </dl>
          </section>

          <Card>
            <CardHeader title="Payment terms and invoices" />
            <ul className="divide-y divide-line">
              {contract.terms.map((term) => {
                const invoice = invoices.find((i) => i.termId === term.id)
                const state = termState(contract, term, finance)
                const milestone = contract.milestones.find((m) => m.id === term.milestoneId)
                return (
                  <li key={term.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0">
                    <div className="min-w-40 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">{term.name}, {term.percent}% {invoice && <InvoiceTag status={invoiceStatus(invoice, today)} />}</p>
                      <p className="text-xs text-muted">{invoice ? `${invoice.number}, due ${date(invoice.dueAt)}` : milestone ? `Invoiced after ${milestone.name}` : 'Invoiced when the contract is signed'}</p>
                    </div>
                    <p className="text-sm font-semibold tabular">{rupiah(termAmount(contract, term.id))}</p>
                    {invoice
                      ? <Link to={`/invoices/${invoice.id}`} className={buttonStyles({ size: 'sm' })}>Open invoice</Link>
                      : <Button size="sm" variant={state === 'ready' ? 'accent' : 'soft'} singleFlight disabled={state !== 'ready'} onClick={() => change(() => services.issue(contract.id, term.id), `Invoice ${term.name} issued`)}><FileText aria-hidden className="size-3.5" />Issue invoice</Button>}
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Milestones" action={<span className="text-xs text-muted tabular">{summary.done} of {contract.milestones.length} done</span>} />
            <ul className="space-y-1">
              {contract.milestones.map((m) => (
                <li key={m.id}>
                  <label className="-mx-2 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-raised">
                    <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={m.doneAt !== null} disabled={contract.status !== 'active'} onChange={(e) => void change(() => services.markMilestone(contract.id, m.id, e.target.checked), e.target.checked ? `${m.name} done` : `${m.name} reopened`)} />
                    <span className="min-w-0"><span className="block text-sm font-medium">{m.name}</span><span className={cn('block text-xs', !m.doneAt && m.due < today ? 'text-danger' : 'text-muted')}>{m.doneAt ? `Done ${date(m.doneAt)}` : `Target ${date(m.due)}${m.due < today ? ', late' : ''}`}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Details" />
            <dl className="grid grid-cols-2 gap-4 text-sm">
              {[['Work', DISCIPLINE[contract.discipline]], ['Contract date', date(contract.signedAt)], ['VAT', percent(contract.tax)], ['Payment due', plural(contract.dueDays, 'day')]].map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            </dl>
          </Card>
          {history
            ? contract.status === 'active' && <RemoveButton label="Cancel contract" warning="You can no longer invoice the remaining terms. Payments already received stay in the reports." onRemove={() => change(() => services.setStatus(contract.id, 'cancelled'), 'Contract cancelled')} />
            : <RemoveButton label="Delete contract" warning={`${contract.number} will be deleted.`} onRemove={async () => {
              if (await act(() => services.removeContract(contract.id), `${contract.number} deleted`)) await navigate('/finance?tab=contracts', { replace: true })
            }} />}
        </div>
      </div>
      {editing && <ContractForm contract={contract} finance={finance} projects={projects} onClose={() => setEditing(false)} onSaved={() => {
        setEditing(false)
        void reload()
      }} />}
    </>
  )
}
