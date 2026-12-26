import { date, percent, rupiah } from '@/lib/format'
import { INVOICE_LABEL, invoiceStatus, openOf, paidOf, type Contract, type Invoice } from '@/domain/finance'
import type { CompanySettings, Project } from '@/domain/project'

/** The printed invoice, the same for the studio and the client. */
export function InvoiceSheet({ invoice, contract, project, company, today }: { invoice: Invoice; contract: Contract; project: Project; company: CompanySettings; today: string }) {
  const term = contract.terms.find((t) => t.id === invoice.termId)
  const beforeTax = Math.round(invoice.amount / (1 + contract.tax))
  return (
    <article className="text-sm">
      <header className="flex flex-wrap justify-between gap-6 border-b-2 border-fg pb-5">
        <div>
          <p className="font-display text-lg font-bold">{company.name}</p>
          <p className="text-muted">{company.address}</p>
          <p className="text-muted">{company.phone}</p>
        </div>
        <div className="sm:text-right">
          <h2 className="font-display text-xl font-bold">Invoice {invoice.number}</h2>
          <p className="text-muted">Issued {date(invoice.issuedAt)}, due {date(invoice.dueAt)}</p>
          <p className="font-semibold">{INVOICE_LABEL[invoiceStatus(invoice, today)]}</p>
        </div>
      </header>
      <dl className="grid gap-4 py-5 sm:grid-cols-3">
        {[['For', project.client], ['Contract', `${contract.number}, ${contract.title}`], ['Project', project.name]].map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
      </dl>
      <div className="flex justify-between gap-4 border-y border-line-strong py-3">
        <span><span className="block font-medium">{term?.name ?? 'Term'}</span><span className="block text-xs text-muted">{term?.percent}% of the contract value {rupiah(contract.value)}</span></span>
        <span className="tabular">{rupiah(beforeTax)}</span>
      </div>
      <dl className="mt-4 ml-auto max-w-sm break-inside-avoid space-y-2 tabular">
        <div className="flex justify-between"><dt className="text-muted">VAT {percent(contract.tax)}</dt><dd>{rupiah(invoice.amount - beforeTax)}</dd></div>
        <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd>{rupiah(invoice.amount)}</dd></div>
        {invoice.payments.map((p) => <div key={p.id} className="flex justify-between text-success"><dt>Paid {date(p.date)}, {p.method}</dt><dd>-{rupiah(p.amount)}</dd></div>)}
        {paidOf(invoice) > 0 && <div className="flex justify-between border-t border-line-strong pt-2 font-semibold"><dt>Left to pay</dt><dd>{rupiah(openOf(invoice))}</dd></div>}
      </dl>
    </article>
  )
}
