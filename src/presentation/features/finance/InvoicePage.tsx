import { useState } from 'react'
import { Printer, Wallet } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { date, rupiah } from '@/lib/format'
import { openOf } from '@/domain/finance'
import { useAction } from '../../hooks/useAction'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { PageHeader } from '../../ui/PageHeader'
import { RemoveButton } from '../../ui/RemoveButton'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { InvoiceSheet } from './InvoiceSheet'
import { PaymentForm } from './PaymentForm'
import { useFinance } from './useFinance'

export function InvoicePage() {
  const { id } = useParams()
  const { finance: services, settings } = useServices()
  const act = useAction()
  const { data, error, reload } = useFinance()
  const company = useResource('company', settings.get)
  const [paying, setPaying] = useState(false)
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data || !company.data) return <CardSkeleton lines={8} />
  const invoice = data.finance.invoices.find((i) => i.id === id)
  const contract = data.finance.contracts.find((c) => c.id === invoice?.contractId)
  const project = data.projects.find((p) => p.id === contract?.projectId)
  if (!invoice || !contract || !project) return <EmptyState title="Invoice not found" action={<Link to="/finance?tab=invoices" className={buttonStyles({ size: 'sm' })}>Go to invoices</Link>} />
  const change = async (job: () => Promise<void>, done: string) => {
    if (await act(job, done)) await reload()
  }
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Finance', to: '/finance?tab=invoices' }, { label: contract.number, to: `/contracts/${contract.id}` }]}
        kicker={project.client}
        title={invoice.number}
        actions={
          <>
            <Button variant="card" onClick={() => print()}><Printer aria-hidden className="size-4" />Print or save PDF</Button>
            {openOf(invoice) > 0 && <Button variant="accent" onClick={() => setPaying(true)}><Wallet aria-hidden className="size-4" />Record payment</Button>}
          </>
        }
      />
      {invoice.claim && <p className="mb-4 rounded-card bg-warning-soft p-4 text-sm text-warning"><strong>Client reported a payment on {date(invoice.claim.at)}.</strong> {invoice.claim.note} Check the bank statement, then record the payment.</p>}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div data-motion="rise" className="print-sheet rounded-card bg-card p-6 shadow-card sm:p-10">
          <InvoiceSheet invoice={invoice} contract={contract} project={project} company={company.data} today={data.today} />
        </div>
        <Card>
          <CardHeader title="Payments" />
          {invoice.payments.length === 0 ? <p className="text-sm text-muted">No payments yet.</p> : (
            <ul className="space-y-4">
              {invoice.payments.map((p) => (
                <li key={p.id}>
                  <p className="flex justify-between gap-3 text-sm font-semibold"><span>{date(p.date)}</span><span className="tabular">{rupiah(p.amount)}</span></p>
                  <p className="text-xs text-muted">{[p.method, p.note].filter(Boolean).join(', ')}</p>
                  <RemoveButton label="Delete payment" warning={`${rupiah(p.amount)} will leave the income report.`} onRemove={() => change(() => services.removePayment(invoice.id, p.id), 'Payment deleted')} />
                </li>
              ))}
            </ul>
          )}
          {!invoice.void && invoice.payments.length === 0 && (
            <div className="mt-4"><RemoveButton label="Cancel invoice" warning="You can invoice this term again under a new number." onRemove={() => change(() => services.voidInvoice(invoice.id), `${invoice.number} cancelled`)} /></div>
          )}
        </Card>
      </div>
      {paying && <PaymentForm invoice={invoice} today={data.today} onClose={() => setPaying(false)} onSaved={() => {
        setPaying(false)
        void reload()
      }} />}
    </>
  )
}
