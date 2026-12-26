import { useEffect } from 'react'
import { useLocation } from 'react-router'

/** Scrolls to the element named in the address, also when the same link is clicked again. */
export function useHashScroll(ready = true) {
  const { hash, key } = useLocation()
  useEffect(() => {
    if (!ready || !hash) return
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  }, [hash, key, ready])
}
