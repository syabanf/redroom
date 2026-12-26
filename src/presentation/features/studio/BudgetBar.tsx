import { useState } from 'react'
import { ChevronUp } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import { percent, rupiah, rupiahShort, signedRupiah } from '@/lib/format'
import { COST_GROUPS, GROUP_LABEL } from '@/domain/estimate'
import { useIsOwner } from '../../hooks/useAccount'
import { BudgetMeter } from '../../ui/BudgetMeter'
import { buttonStyles } from '../../ui/buttonStyles'
import { ImpactList } from '../../ui/ImpactList'
import { useStudio } from './useStudio'

/** The live budget under the canvas, with the business impact of the last edit. */
export function BudgetBar() {
  const { budget, project, change } = useStudio()
  const owner = useIsOwner()
  const [open, setOpen] = useState(false)
  const delta = change?.impact.totalDelta ?? 0
  return (
    <section aria-label="Live estimate" className="@container relative rounded-card bg-ink text-white shadow-float">
      {open && (
        <div className="absolute inset-x-0 bottom-full z-20 mb-2 grid max-h-[60dvh] gap-5 overflow-y-auto rounded-card bg-card p-5 text-fg shadow-float md:grid-cols-2">
          <div>
            <h3 className="mb-3 text-sm font-semibold">Price breakdown</h3>
            <dl className="space-y-2 text-sm">
              {COST_GROUPS.map((g) => (
                <div key={g} className="flex justify-between gap-3"><dt className="text-muted">{GROUP_LABEL[g]}</dt><dd className="tabular">{rupiah(budget.lines.filter((l) => l.group === g).reduce((s, l) => s + (owner ? l.cost : l.price), 0))}</dd></div>
              ))}
              {owner && <><div className="flex justify-between gap-3 border-t border-line pt-2"><dt className="text-muted">Overhead {percent(project.rates.overhead)}</dt><dd className="tabular">{rupiah(budget.overhead)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Margin {percent(project.rates.margin)}</dt><dd className="tabular">{rupiah(budget.margin)}</dd></div></>}
              <div className="flex justify-between gap-3"><dt className="text-muted">VAT {percent(project.rates.tax)}</dt><dd className="tabular">{rupiah(budget.tax)}</dd></div>
              <div className="flex justify-between gap-3 border-t border-line pt-2 font-semibold"><dt>Client price</dt><dd className="tabular">{rupiah(budget.total)}</dd></div>
            </dl>
            <Link to={`/projects/${project.id}/budget`} className={buttonStyles({ size: 'sm', className: 'mt-4' })}>Open full estimate</Link>
          </div>
          <div>
            <h3 className="mb-1 text-sm font-semibold">Effect of the last change</h3>
            {change ? (
              <>
                <p className="mb-2 text-xs text-muted">{change.label}.{owner && ` Cost ${signedRupiah(change.impact.costDelta)}, margin ${signedRupiah(change.impact.marginDelta)}.`}</p>
                <ImpactList impact={change.impact} limit={6} />
              </>
            ) : <p className="text-sm text-muted">The last change did not affect the cost.</p>}
          </div>
        </div>
      )}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full cursor-pointer items-center gap-4 px-4 py-3 text-left sm:gap-6 sm:px-5">
        <span className="shrink-0">
          <span className="block text-[11px] text-on-ink-muted">Estimate including VAT</span>
          <span className="block font-display text-lg font-bold tabular sm:text-xl" title={rupiah(budget.total)}><span className="sm:hidden">{rupiahShort(budget.total)}</span><span className="max-sm:hidden">{rupiah(budget.total)}</span></span>
        </span>
        <span className="hidden min-w-0 flex-1 md:block"><BudgetMeter onInk total={budget.total} target={project.targetBudget} /></span>
        <span aria-live="polite" className="ml-auto min-w-0">
          {change && delta !== 0 && (
            <span key={change.id} className={cn('flex animate-rise items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold tabular', delta > 0 ? 'bg-accent text-white' : 'bg-white/10 text-white')}>
              <span className="hidden max-w-40 truncate font-medium opacity-80 @3xl:inline">{change.label}</span>{signedRupiah(delta)}
            </span>
          )}
        </span>
        <ChevronUp aria-hidden className={cn('size-5 shrink-0 text-on-ink-muted transition-transform', open && 'rotate-180')} />
      </button>
    </section>
  )
}
