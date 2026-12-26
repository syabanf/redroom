import { useToast } from '../ui/useToast'

/** Runs a mutation and reports the outcome. Returns null when it failed, so the caller keeps its input. */
export function useAction() {
  const toast = useToast()
  return async function act<T>(job: () => Promise<T>, done?: string | { title: string; description?: string }): Promise<{ value: T } | null> {
    try {
      const value = await job()
      if (done) toast(typeof done === 'string' ? { title: done } : done)
      return { value }
    } catch (error) {
      toast({ tone: 'danger', title: error instanceof Error ? error.message : 'Something went wrong.' })
      return null
    }
  }
}
