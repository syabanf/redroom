import { useRouteError } from 'react-router'
import { ErrorState } from '@/presentation/ui/States'

export function RouteError() {
  const error = useRouteError()
  return (
    <main className="mx-auto max-w-xl p-6">
      <ErrorState title="This page stopped working." error={error instanceof Error ? error : new Error('Reload to try again.')} onRetry={() => location.reload()} />
    </main>
  )
}
