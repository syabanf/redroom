import type { ReactNode } from 'react'
import { RotateCw, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from './Button'

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-panel bg-raised', className)} />
}

/** A card-sized placeholder while a resource loads. */
export function CardSkeleton({ className, lines = 3 }: { className?: string; lines?: number }) {
  return (
    <div role="status" aria-label="Loading" className={cn('rounded-card bg-card p-5 shadow-card', className)}>
      <Skeleton className="mb-5 h-6 w-32" />
      <div className="space-y-3">
        {Array.from({ length: lines }, (_, i) => (
          <Skeleton key={i} className={cn('h-10', i === lines - 1 && 'w-2/3')} />
        ))}
      </div>
    </div>
  )
}

/**
 * A failed load. `warning` (default) suits anything the user can fix or retry: yellow icon, neutral text.
 * `danger` is only for failures the user cannot fix from here. `action` holds the fix, such as a link to setup.
 */
export function ErrorState({
  error,
  onRetry,
  tone = 'warning',
  title = 'The data could not be loaded.',
  action,
  className,
}: {
  error: Error
  onRetry?: () => void
  tone?: 'warning' | 'danger'
  title?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn('flex items-start gap-3 rounded-panel p-4', tone === 'warning' ? 'bg-warning-soft' : 'bg-danger-soft', className)}
    >
      <TriangleAlert aria-hidden className={cn('mt-0.5 size-5 shrink-0', tone === 'warning' ? 'text-warning' : 'text-danger')} />
      <div className="flex min-w-0 flex-col items-start gap-3">
        <p className="text-sm text-body">
          <span className="font-semibold text-fg">{title}</span> {error.message}
        </p>
        {(action || onRetry) && (
          <div className="flex flex-wrap gap-2">
            {action}
            {onRetry && (
              <Button size="sm" variant="soft" onClick={onRetry}>
                <RotateCw aria-hidden className="size-3.5" />
                Try again
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/** Title says what is missing, the sentence names the button that fills it, `action` is that button. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-panel border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="max-w-xs text-sm text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
