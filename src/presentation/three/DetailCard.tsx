import { X } from 'lucide-react'
import type { Detail } from '@/domain/detail'

/** The answer to a click on the walk: what it is, what it is made of and what it costs. */
export function DetailCard({ detail, onClose }: { detail: Detail; onClose: () => void }) {
  return (
    <aside aria-live="polite" aria-label="Details" className="absolute top-16 right-3 z-10 max-h-[calc(100%-9rem)] w-72 max-w-[calc(100%-1.5rem)] animate-rise overflow-y-auto rounded-card bg-card p-4 text-fg shadow-float">
      <div className="flex items-start gap-3">
        {detail.color && <span aria-hidden className="size-11 shrink-0 rounded-xl ring-1 ring-black/10" style={{ background: detail.color }} />}
        <div className="min-w-0 flex-1"><p className="text-xs text-muted">{detail.kind}</p><p className="font-semibold">{detail.title}</p></div>
        <button type="button" aria-label="Close details" onClick={onClose} className="-mt-2 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-raised"><X aria-hidden className="size-4" /></button>
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        {detail.rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="shrink-0 text-muted">{k}</dt><dd className="text-right font-medium tabular">{v}</dd></div>)}
      </dl>
      <div className="mt-3 rounded-2xl bg-raised p-3">
        {detail.price ? <><p className="text-xs text-muted">{detail.price.label}</p><p className="font-display text-xl font-bold tabular">{detail.price.value}</p></> : <p className="text-sm text-muted">Adds no cost to the estimate.</p>}
      </div>
    </aside>
  )
}
