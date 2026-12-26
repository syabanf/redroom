import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface FilterOption<T extends string> {
  value: T
  label: string
  count?: number
  icon?: LucideIcon
  /** Text colour class for the icon while the option is not selected. */
  tone?: string
}

interface Props<T extends string> {
  options: readonly FilterOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  /** `pill` for the main filter. `line` for a second filter under it, so the two layers read apart. */
  look?: 'pill' | 'line'
}

/** Single-select filter with icons and counts. */
export function FilterChips<T extends string>({ options, value, onChange, label, look = 'pill' }: Props<T>) {
  const line = look === 'line'
  return (
    <div role="group" aria-label={label} className={cn('no-scrollbar flex max-w-full overflow-x-auto', line ? 'w-full gap-1 border-b border-line' : '-mx-1 gap-1.5 p-1')}>
      {options.map(({ value: option, label: text, count, icon: Icon, tone }) => {
        const on = option === value
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option)}
            className={cn(
              'flex shrink-0 cursor-pointer items-center gap-1.5 text-sm font-medium transition-colors',
              line ? 'h-11 border-b-2 px-3 -outline-offset-2' : 'h-10 rounded-full px-3.5 md:h-9',
              line ? (on ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg') : on ? 'bg-invert text-on-invert' : 'bg-raised text-muted hover:text-fg',
            )}
          >
            {Icon && <Icon aria-hidden className={cn('size-4 shrink-0', (line || !on) && tone)} />}
            {text}
            {count !== undefined && <span className={cn('text-xs tabular', line ? 'rounded-full bg-raised px-1.5 py-0.5' : 'opacity-70')}>{count}</span>}
          </button>
        )
      })}
    </div>
  )
}
