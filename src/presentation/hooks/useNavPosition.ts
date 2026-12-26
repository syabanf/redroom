import { useSyncExternalStore } from 'react'

type NavPosition = 'side' | 'top'

const KEY = 'redroom-nav'
const listeners = new Set<() => void>()
let position: NavPosition = 'side'
try {
  if (localStorage.getItem(KEY) === 'top') position = 'top'
} catch {
  // Blocked storage: the menu starts at the side.
}

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  return () => listeners.delete(onChange)
}

function setPosition(next: NavPosition) {
  position = next
  listeners.forEach((notify) => notify())
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // The choice lasts for this page only.
  }
}

/** Where the desktop menu sits, stored per browser. Phones always use the bottom bar. */
export const useNavPosition = () => [useSyncExternalStore(subscribe, () => position), setPosition] as const
