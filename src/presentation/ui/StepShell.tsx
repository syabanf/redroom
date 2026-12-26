import { useContext, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from './Button'
import { useToast } from './useToast'
import { WizardProgress } from './wizardProgress'

interface StepShellProps {
  title: string
  description?: string
  /** Shows Back. Going back keeps every answer. */
  back?: () => void
  /** Validates, saves and advances. A thrown error becomes a danger toast and the step keeps its input. */
  onNext: () => Promise<void>
  nextLabel?: string
  /** Keeps Next locked after `onNext` resolved, while the next screen loads (see useNavigateAfterSave). */
  pending?: boolean
  children: ReactNode
}

/** The right panel of one wizard step: the screen's one h1, the step body, then progress, Back and Next. */
export function StepShell({ title, description, back, onNext, nextLabel = 'Next', pending = false, children }: StepShellProps) {
  const { step, total } = useContext(WizardProgress)
  const toast = useToast()
  const percent = Math.round((step / total) * 100)

  async function next() {
    try {
      await onNext()
    } catch (error) {
      toast({ tone: 'danger', title: error instanceof Error ? error.message : 'This step could not be saved.' })
    }
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="@container flex-1 space-y-6 p-4 sm:p-8 md:overflow-y-auto lg:px-10">
        <header>
          <p className="text-xs font-semibold tracking-wide text-accent-text uppercase">
            Step {step} of {total}
          </p>
          <h1 className="mt-1 text-[22px] leading-tight font-bold tracking-tight sm:text-[28px]">
            {title.replace(/\.$/, '')}
            <span className="text-accent">.</span>
          </h1>
          {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>}
        </header>
        {children}
      </div>
      <footer className="sticky bottom-0 z-10 flex items-center gap-3 border-t border-line bg-card/95 px-4 py-3 backdrop-blur sm:px-8 sm:py-4 lg:px-10">
        <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
          <div
            role="progressbar"
            aria-label="Progress"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={step}
            className="h-1.5 w-full max-w-56 overflow-hidden rounded-full bg-control"
          >
            <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${percent}%` }} />
          </div>
          <span className="text-xs text-muted tabular">{percent}%</span>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          {back && (
            <Button variant="soft" onClick={back} className="flex-1 sm:flex-none">
              <ChevronLeft aria-hidden className="size-4" />
              Back
            </Button>
          )}
          <Button variant="accent" singleFlight loading={pending} onClick={next} className="flex-[2] sm:flex-none">
            {nextLabel}
            <ChevronRight aria-hidden className="size-4" />
          </Button>
        </div>
      </footer>
    </section>
  )
}
