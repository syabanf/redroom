import { date, number, percent, rupiah } from '@/lib/format'
import { COST_GROUPS, GROUP_LABEL } from '@/domain/estimate'
import type { CompanySettings, Project, Revision } from '@/domain/project'

/** The client's view of a price: no cost, margin or supplier anywhere. */
export function QuotationSheet({ project, revision, company }: { project: Project; revision: Revision; company: CompanySettings }) {
  const { estimate } = revision
  const until = new Date(revision.createdAt)
  until.setDate(until.getDate() + company.validDays)
  return (
    <article className="text-sm">
      <header className="flex flex-wrap justify-between gap-6 border-b-2 border-fg pb-5">
        <div>
          <p className="font-display text-lg font-bold">{company.name}</p>
          <p className="text-muted">{company.address}</p>
          <p className="text-muted">{company.phone}</p>
        </div>
        <div className="sm:text-right">
          <h2 className="font-display text-xl font-bold">Quotation</h2>
          <p className="text-muted">{project.code}/R{revision.number}, {date(revision.createdAt)}</p>
          <p className="text-muted">Valid until {date(until.toISOString())}</p>
        </div>
      </header>
      <dl className="grid gap-4 py-5 sm:grid-cols-3">
        {[['For', project.client], ['Project', project.name], ['Location', project.location]].map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-semibold">{v || 'Not filled in'}</dd></div>)}
      </dl>
      {COST_GROUPS.map((group) => {
        const lines = estimate.lines.filter((l) => l.group === group)
        return lines.length > 0 && (
          <section key={group} className="mb-5">
            <h3 className="flex justify-between gap-3 border-b border-line-strong pb-2 font-semibold"><span>{GROUP_LABEL[group]}</span><span className="tabular">{rupiah(lines.reduce((s, l) => s + l.price, 0))}</span></h3>
            <ul className="divide-y divide-line">
              {lines.map((l) => (
                <li key={l.key} className="grid break-inside-avoid grid-cols-[1fr_auto] gap-x-4 py-2 sm:grid-cols-[1fr_7rem_9rem]">
                  <span className="min-w-0"><span className="block font-medium">{l.name}</span>{l.note && <span className="block text-xs text-muted">{l.note}</span>}</span>
                  <span className="text-muted tabular max-sm:order-last sm:text-right">{number(l.qty)} {l.unit}</span>
                  <span className="text-right tabular">{rupiah(l.price)}</span>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      <dl className="ml-auto max-w-sm break-inside-avoid space-y-2 border-t-2 border-fg pt-4 tabular">
        <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd>{rupiah(estimate.subtotal)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">VAT {percent(estimate.subtotal ? estimate.tax / estimate.subtotal : 0)}</dt><dd>{rupiah(estimate.tax)}</dd></div>
        <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd>{rupiah(estimate.total)}</dd></div>
      </dl>
      {revision.decision && revision.status === 'approved' && <p className="mt-6 rounded-xl bg-success-soft p-3 text-success">Approved by {revision.decision.by} on {date(revision.decision.at)}.</p>}
    </article>
  )
}
