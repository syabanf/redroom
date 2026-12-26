import { useCallback, useEffect, useRef, useState } from 'react'

/** Loads async data for a page. A new `key` clears the old data; `reload` keeps it on screen. */
export function useResource<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<{ key: string; data: T | null; error: Error | null }>({ key, data: null, error: null })
  const latest = useRef(load)
  const run = useRef(0)
  useEffect(() => {
    latest.current = load
  })

  const reload = useCallback(async () => {
    const id = ++run.current
    try {
      const data = await latest.current()
      if (id === run.current) setState({ key, data, error: null })
    } catch (error) {
      if (id === run.current) setState({ key, data: null, error: error instanceof Error ? error : new Error(String(error)) })
    }
  }, [key])

  useEffect(() => {
    void reload()
    return () => {
      // A counter, not a node: bumping it makes a late answer stale.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      run.current++
    }
  }, [reload])

  const current = state.key === key
  const setData = useCallback((data: T) => setState({ key, data, error: null }), [key])
  return { data: current ? state.data : null, error: current ? state.error : null, reload, setData }
}
