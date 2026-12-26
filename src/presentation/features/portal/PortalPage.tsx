import { useState, type ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { date, rupiah, plural } from '@/lib/format'
import { contractSummary, invoiceStatus, liveInvoices, openOf, paidOf, type Invoice } from '@/domain/finance'
import { sameName } from '@/domain/master'
import { DISCIPLINE, latestShared, REVISION_LABEL } from '@/domain/project'
import { useAccount } from '../../hooks/useAccount'
import { useAction } from '../../hooks/useAction'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { BrandMark } from '../../ui/BrandMark'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { Dialog } from '../../ui/Dialog'
import { TextArea } from '../../ui/Labeled'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Steps } from '../../ui/Steps'
import { HelpButton } from '../guide/HelpButton'
import { InvoiceSheet } from '../finance/InvoiceSheet'
import { milestoneSteps } from '../finance/schedule'
import { ContractTag, InvoiceTag } from '../finance/tags'

function Shell({ company, title, action, children }: { company: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas canvas-glow">
      <header className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 p-4 text-white sm:px-6">
        <BrandMark className="size-10 shadow-card" />
        <div className="mr-auto min-w-0 text-fg"><h1 className="font-display text-xl font-semibold">{title}</h1><p className="text-xs text-muted">{company}</p></div>
        <span className="text-fg"><HelpButton size="icon" /></span>
        {action}
      </header>
      <main className="mx-auto max-w-5xl space-y-4 px-4 pb-10 sm:px-6">{children}</main>
    </div>
  )
}

/** What one client sees across all of their projects: progress, contracts, invoices and payment status. */
export function PortalPage() {
  const { clientId } = useParams()
  const isClient = useAccount().role === 'client'
  const [params, setParams] = useSearchParams()
  const { auth, finance: services, master, settings } = useServices()
  const act = useAction()
  const { data, error, reload } = useResource(`portal-${clientId}`, async () => {
    const [money, lists, company] = await Promise.all([services.load(), master.list(), settings.get()])
    return { ...money, client: lists.clients.find((c) => c.record.id === clientId)?.record, company }
  })
  const [claiming, setClaiming] = useState<Invoice | null>(null)
  const [note, setNote] = useState('')
  if (error) return <div className="p-6"><ErrorState error={error} onRetry={reload} /></div>
  if (!data) return <div className="p-6"><CardSkeleton lines={8} /></div>
  const { client, company, finance, today } = data
  if (!client) return <div className="p-6"><EmptyState title="Client portal not found" action={<Link to="/master" className={buttonStyles({ size: 'sm' })}>Go to clients</Link>} /></div>

  const projects = data.projects.filter((p) => sameName(p.client, client.name))
  const contracts = finance.contracts.filter((c) => c.status !== 'draft' && projects.some((p) => p.id === c.projectId))
  const invoices = contracts.flatMap((c) => liveInvoices(finance, c.id)).sort((a, b) => a.dueAt.localeCompare(b.dueAt))
  const shown = invoices.find((i) => i.id === params.get('invoice'))
  if (shown) {
    const contract = contracts.find((c) => c.id === shown.contractId)!
    return (
      <Shell company={company.name} title={shown.number} action={<><Button size="sm" variant="ghost" onClick={() => setParams({})}>Back</Button><Button size="sm" variant="accent" onClick={() => print()}><Printer aria-hidden className="size-4" />Print or save PDF</Button></>}>
        <div className="print-sheet rounded-card bg-card p-6 shadow-card sm:p-10"><InvoiceSheet invoice={shown} contract={contract} project={projects.find((p) => p.id === contract.projectId)!} company={company} today={today} /></div>
      </Shell>
    )
  }

  const open = invoices.filter((i) => openOf(i) > 0)
  const owed = open.reduce((sum, i) => sum + openOf(i), 0)
  const value = contracts.filter((c) => c.status === 'active').reduce((sum, c) => sum + c.value, 0)
  const paid = invoices.reduce((sum, i) => sum + paidOf(i), 0)
  return (
    <Shell company={company.name} title={`Hello, ${client.name}`} action={isClient ? <Button variant="card" size="sm" onClick={auth.signOut}>Log out</Button> : <Link to="/master" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>Close client view</Link>}>
      <section className="relative isolate overflow-hidden rounded-hero bg-ink p-6 text-white shadow-float">
        <span aria-hidden className="absolute -top-20 -right-16 -z-10 size-56 rounded-full bg-accent/30 blur-3xl" />
        <h2 className="text-sm text-on-ink-muted">To pay</h2>
        <p className="mt-2 font-display text-4xl font-bold tabular">{rupiah(owed)}</p>
        <p className="mt-1 text-sm text-on-ink-muted">{open[0] ? `Next due ${date(open[0].dueAt)}` : 'No open bills'}</p>
        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[['Contract value', rupiah(value)], ['Paid so far', rupiah(paid)], ['Contracts', `${contracts.length} in ${plural(projects.length, 'project')}`]].map(([k, v]) => <div key={k} className="rounded-2xl bg-white/5 p-3"><dt className="text-xs text-on-ink-muted">{k}</dt><dd className="mt-1 font-semibold tabular">{v}</dd></div>)}
        </dl>
      </section>

      <Card>
        <CardHeader title="Invoices" />
        {invoices.length === 0 ? <p className="text-sm text-muted">No invoices yet.</p> : (
          <ul className="divide-y divide-line">
            {invoices.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <div className="min-w-48 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">{i.number} <InvoiceTag status={invoiceStatus(i, today)} /></p>
                  <p className="text-xs text-muted">{contracts.find((c) => c.id === i.contractId)!.title}, due {date(i.dueAt)}</p>
                  {i.claim && <p className="mt-1 text-xs text-warning">You reported this paid on {date(i.claim.at)}. The studio is checking it.</p>}
                </div>
                <p className="text-sm font-semibold tabular">{rupiah(i.amount)}</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => setParams({ invoice: i.id })}>View</Button>
                  {openOf(i) > 0 && !i.claim && <Button size="sm" variant="accent" onClick={() => {
                    setNote('')
                    setClaiming(i)
                  }}>I have paid</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {projects.map((project) => {
        const shared = latestShared(project)
        return (
          <Card key={project.id}>
            <CardHeader title={project.name} action={shared && <Link to={`/review/${project.id}/${shared.id}`} className={buttonStyles({ size: 'sm', variant: shared.status === 'sent' ? 'accent' : 'soft' })}>View 3D design</Link>} />
            {shared && <p className="-mt-2 mb-4 text-sm text-muted">Design revision {shared.number}: {REVISION_LABEL[shared.status].toLowerCase()}</p>}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {contracts.filter((c) => c.projectId === project.id).map((c) => {
                const summary = contractSummary(c, finance)
                return (
                  <section key={c.id} aria-label={c.title}>
                    <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">{c.title} <ContractTag status={summary.status} /></h3>
                    <p className="mt-0.5 mb-4 text-xs text-muted">{c.number}, {DISCIPLINE[c.discipline]}, {rupiah(c.value)}, paid {rupiah(summary.paid)}</p>
                    <Steps label={`Milestones of ${c.title}`} steps={milestoneSteps(c, today)} />
                  </section>
                )
              })}
            </div>
            {!contracts.some((c) => c.projectId === project.id) && <p className="text-sm text-muted">No contracts in this project yet.</p>}
          </Card>
        )
      })}

      {claiming && (
        <Dialog title={`Report payment of ${claiming.number}`} description="The studio matches it with the bank statement before the status changes to paid." onClose={() => setClaiming(null)}>
          <div className="space-y-4">
            <TextArea value={note} onChange={setNote} rows={3} placeholder="Bank, transfer date and sender name" />
            <Button variant="accent" singleFlight className="w-full" onClick={async () => {
              if (!(await act(() => services.claimPaid(claiming.id, note), 'Message sent to the studio'))) return
              setClaiming(null)
              void reload()
            }}>Send message</Button>
          </div>
        </Dialog>
      )}
    </Shell>
  )
}
