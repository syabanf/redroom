import { useSyncExternalStore } from 'react'

/** What the active 3D tool reports while the pointer moves. It changes on every move, so it stays out of React state higher up. */
interface Readout {
  /** Size, distance or angle so far. Empty before the first click. */
  value: string
  /** What the pointer snapped to, or why the step can't be done. */
  note: string
  problem: boolean
}

const EMPTY: Readout = { value: '', note: '', problem: false }
let readout = EMPTY
const listeners = new Set<() => void>()
let receive: ((text: string) => boolean) | null = null

export function report(next: Readout) {
  if (next.value === readout.value && next.note === readout.note && next.problem === readout.problem) return
  readout = next
  for (const l of listeners) l()
}
export const clearReadout = () => report(EMPTY)

/** The active tool takes typed sizes here. Returns a function that stops it. */
export function onEntry(take: (text: string) => boolean) {
  receive = take
  return () => {
    if (receive === take) receive = null
  }
}
/** Hands a typed size to the active tool. False when the tool can't use it. */
export const enter = (text: string) => receive?.(text) ?? false

export const useReadout = () => useSyncExternalStore((l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}, () => readout)
