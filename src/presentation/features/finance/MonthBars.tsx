import { cn } from '@/lib/cn'
import { rupiah, rupiahShort } from '@/lib/format'

export interface MonthPoint {
  month: string
  received: number
  billed: number
}

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Rounds the top of the axis up to 1, 2 or 5 times a power of ten. */
function axisTop(value: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, value)))
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= value)!
}

/** Billed next to received per month. Every month is a button that filters the payments behind it. */
export function MonthBars({ points, selected, onSelect }: { points: readonly MonthPoint[]; selected: string | null; onSelect: (month: string) => void }) {
  const top = axisTop(Math.max(...points.flatMap((p) => [p.received, p.billed])))
  return (
    <div>
      <ul className="mb-3 flex gap-4 text-xs text-muted">
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-accent" />Money in</li>
        <li className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-chart-muted" />Invoiced</li>
      </ul>
      <div className="relative">
        {[1, 0.5].map((k) => (
          <span key={k} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line-strong" style={{ top: `${(1 - k) * 11}rem` }}>
            <span className="absolute -top-2 left-0 bg-card pr-1.5 text-[11px] text-muted tabular">{rupiahShort(top * k)}</span>
          </span>
        ))}
        <div role="group" aria-label="Money in and invoiced by month" className="grid grid-cols-12 gap-0.5 pl-14 sm:gap-1.5">
          {points.map((p, i) => (
            <button
              key={p.month}
              type="button"
              aria-pressed={selected === p.month}
              aria-label={`${NAMES[i]}: ${rupiah(p.received)} in, ${rupiah(p.billed)} invoiced`}
              title={`${NAMES[i]}: ${rupiah(p.received)} in, ${rupiah(p.billed)} invoiced`}
              onClick={() => onSelect(p.month)}
              className={cn('cursor-pointer rounded-lg text-[11px] text-muted hover:bg-raised', selected === p.month && 'bg-raised font-semibold text-fg')}
            >
              <span className="flex h-44 items-end justify-center gap-0.5 border-b border-line-strong">
                <span className="w-2/5 max-w-6 rounded-t-md bg-accent transition-[height]" style={{ height: `${(p.received / top) * 100}%` }} />
                <span className="w-2/5 max-w-6 rounded-t-md bg-chart-muted transition-[height]" style={{ height: `${(p.billed / top) * 100}%` }} />
              </span>
              <span className="block py-1">{NAMES[i]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
