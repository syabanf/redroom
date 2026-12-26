import type { ReactNode } from 'react'
import { Check, Lock } from 'lucide-react'
import { cn } from '@/lib/cn'
import { BrandMark } from './BrandMark'

export interface SetupFrameStep {
  key: string
  label: string
  hint: string
}

interface SetupFrameProps {
  title: ReactNode
  subtitle: string
  intro: string
  footnote?: string
  steps: readonly SetupFrameStep[]
  /** The active step, from 1. */
  step: number
  /** How many steps are finished. */
  done: number
  /** Without it the step list is a marker only, not buttons. */
  onSelect?: (step: number) => void
  /** Disables the steps the user has not reached. */
  canSelect?: (step: number) => boolean
  /** A button in the panel foot, such as "Exit". Moves beside the title on phones. */
  action?: ReactNode
  /** The right panel, usually a StepShell. */
  children: ReactNode
  className?: string
}

/**
 * The two-panel frame every wizard shares: an ink panel with the brand and the step list, the step on the right.
 * Phones fold the list into a segmented strip and a "Step 2 of 5" line under the title.
 */
export function SetupFrame({ title, subtitle, intro, footnote, steps, step, done, onSelect, canSelect, action, children, className }: SetupFrameProps) {
  const total = steps.length
  return (
    <div
      className={cn(
        'flex flex-col overflow-clip rounded-hero bg-card shadow-float md:grid md:h-[min(52rem,calc(100dvh-5rem))] md:grid-cols-[15.5rem_minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)]',
        className,
      )}
    >
      <aside className="relative isolate flex flex-col gap-4 overflow-hidden bg-ink p-4 text-on-ink sm:p-5 md:gap-6 md:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-2/3"
          style={{ background: 'radial-gradient(circle at 15% 100%, color-mix(in oklch, var(--color-accent) 28%, transparent), transparent 65%)' }}
        />
        <div className="flex items-center gap-3">
          <BrandMark className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base leading-tight font-bold md:text-lg">{title}</p>
            <p className="truncate text-xs text-on-ink-muted">{subtitle}</p>
          </div>
          {action && <div className="md:hidden">{action}</div>}
        </div>
        <p className="hidden text-sm leading-relaxed text-on-ink-muted md:block">{intro}</p>

        <div className="space-y-2 md:hidden">
          <div className="flex gap-1" aria-hidden>
            {steps.map((item, i) => (
              <span
                key={item.key}
                className={cn('h-1.5 flex-1 rounded-full transition-colors', i + 1 === step ? 'bg-accent' : i + 1 <= done ? 'bg-white/60' : 'bg-white/15')}
              />
            ))}
          </div>
          <p className="text-xs text-on-ink-muted" aria-live="polite">
            Step {step} of {total}: {steps[step - 1]?.label}
          </p>
        </div>

        <ol aria-label="Step" className="-mx-2 hidden min-h-0 flex-1 overflow-y-auto px-2 md:block">
          {steps.map((item, i) => {
            const n = i + 1
            const active = n === step
            const finished = n <= done && !active
            const marker = (
              <>
                <span
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular',
                    active
                      ? 'border-transparent bg-accent text-white ring-4 ring-accent/25'
                      : finished
                        ? 'border-transparent bg-white text-ink'
                        : 'border-white/20 bg-ink text-on-ink-muted',
                  )}
                >
                  {finished ? <Check aria-hidden className="size-4" strokeWidth={3} /> : n}
                </span>
                <span className="min-w-0">
                  <span className={cn('block truncate text-sm font-medium', active || finished ? 'text-on-ink' : 'text-on-ink-muted')}>
                    {item.label}
                  </span>
                  <span className="block truncate text-xs text-on-ink-muted">{item.hint}</span>
                </span>
              </>
            )
            const row = cn('relative flex w-full items-center gap-3 rounded-panel px-2.5 py-2 text-left transition-colors', active && 'bg-white/10')
            return (
              <li key={item.key} className="relative pb-1 last:pb-0">
                {n < total && (
                  <span aria-hidden className={cn('absolute top-11 bottom-0 left-[1.6rem] w-px', n <= done ? 'bg-accent/60' : 'bg-white/15')} />
                )}
                {onSelect ? (
                  <button
                    type="button"
                    disabled={canSelect ? !canSelect(n) : false}
                    onClick={() => onSelect(n)}
                    aria-current={active ? 'step' : undefined}
                    className={cn(row, 'cursor-pointer disabled:cursor-not-allowed disabled:opacity-40', !active && 'enabled:hover:bg-white/5')}
                  >
                    {marker}
                  </button>
                ) : (
                  <div aria-current={active ? 'step' : undefined} className={row}>
                    {marker}
                  </div>
                )}
              </li>
            )
          })}
        </ol>

        {(footnote || action) && (
          <div className="hidden space-y-3 border-t border-white/10 pt-4 md:block">
            {footnote && (
              <p className="flex items-start gap-2 text-xs leading-relaxed text-on-ink-muted">
                <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                {footnote}
              </p>
            )}
            {action && <div>{action}</div>}
          </div>
        )}
      </aside>
      {children}
    </div>
  )
}
