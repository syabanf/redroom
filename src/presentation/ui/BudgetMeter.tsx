import { cn } from '@/lib/cn'
import { percent, rupiahShort } from '@/lib/format'

/** The estimate against the client's target. Red past the target, with the overshoot in words. */
export function BudgetMeter({ total, target, onInk = false }: { total: number; target: number; onInk?: boolean }) {
  const ratio = target > 0 ? total / target : 0
  const over = total > target
  return (
    <div>
      <div className={cn('h-2 overflow-hidden rounded-full', onInk ? 'bg-white/15' : 'bg-raised')}>
        <div className={cn('h-full rounded-full transition-[width] duration-500', over ? 'bg-accent' : onInk ? 'bg-white' : 'bg-forest')} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </div>
      <p className={cn('mt-1.5 flex flex-wrap justify-between gap-x-2 text-xs tabular', onInk ? 'text-on-ink-muted' : 'text-muted')}>
        <span>{percent(ratio)} of target {rupiahShort(target)}</span>
        <span className={cn('font-semibold whitespace-nowrap', over ? (onInk ? 'text-coral' : 'text-danger') : onInk ? 'text-white' : 'text-fg')}>
          {over ? `${rupiahShort(total - target)} over` : `${rupiahShort(target - total)} left`}
        </span>
      </p>
    </div>
  )
}
