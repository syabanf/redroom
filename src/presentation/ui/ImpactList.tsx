import { number, signedRupiah, plural } from '@/lib/format'
import type { Impact } from '@/domain/estimate'
import { cn } from '@/lib/cn'

/** Line-by-line price changes between two versions of a design. */
export function ImpactList({ impact, limit = Infinity }: { impact: Impact; limit?: number }) {
  if (impact.changes.length === 0) return <p className="text-sm text-muted">No cost changes.</p>
  const rest = impact.changes.length - limit
  return (
    <ul className="divide-y divide-line">
      {impact.changes.slice(0, limit).map((c) => (
        <li key={c.key} className="flex items-baseline justify-between gap-3 py-2 text-sm">
          <span className="min-w-0">
            <span className="block truncate font-medium">{c.name}</span>
            <span className="block text-xs text-muted tabular">{c.before === 0 ? `New, ${number(c.after)} ${c.unit}` : c.after === 0 ? `Removed, ${number(c.before)} ${c.unit}` : `${number(c.before)} to ${number(c.after)} ${c.unit}`}</span>
          </span>
          <span className={cn('shrink-0 font-semibold tabular', c.priceDelta > 0 ? 'text-danger' : 'text-success')}>{signedRupiah(c.priceDelta)}</span>
        </li>
      ))}
      {rest > 0 && <li className="py-2 text-xs text-muted">{plural(rest, 'other change')}</li>}
    </ul>
  )
}
