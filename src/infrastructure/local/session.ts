import type { SessionPort } from '@/application/ports'

const KEY = 'redroom-session'
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

let account: string | null = null
try {
  account = localStorage.getItem(KEY)
} catch {
  // Blocked storage: the session lasts for this page only.
}

if (typeof addEventListener === 'function') {
  addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    account = e.newValue
    notify()
  })
}

/** Remembers a name, not a proof of identity. A server has to replace this before real clients sign in. */
export const session: SessionPort = {
  get: () => account,
  set(next) {
    account = next
    try {
      if (next) localStorage.setItem(KEY, next)
      else localStorage.removeItem(KEY)
    } catch {
      // See above.
    }
    notify()
  },
  onChange(listener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
