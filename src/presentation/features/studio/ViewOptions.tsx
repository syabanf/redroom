import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, X, type LucideIcon } from 'lucide-react'
import { meters } from '@/lib/format'
import { levelsOf } from '@/domain/bim'
import { floorBounds, type Floor } from '@/domain/design'
import type { FaceStyle } from '../../three/LineStyle'
import type { ViewName } from '../../three/Scene3D'
import type { Cut } from '../../three/cut'
import { Button } from '../../ui/Button'
import { Tabs } from '../../ui/Tabs'

/** A button that opens a small panel under the toolbar it sits in. A click outside or Escape closes it. */
export function Drop({ label, icon: Icon, children }: { label: string; icon: LucideIcon; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      setOpen(false)
      root.current?.querySelector('button')?.focus()
    }
    addEventListener('pointerdown', outside, true)
    addEventListener('keydown', key, true)
    return () => {
      removeEventListener('pointerdown', outside, true)
      removeEventListener('keydown', key, true)
    }
  }, [open])
  return (
    <div ref={root}>
      <Button variant="card" size="sm" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}><Icon aria-hidden className="size-4" /><span className="max-sm:sr-only">{label}</span><ChevronDown aria-hidden className="size-3.5" /></Button>
      {open && <div role="group" aria-label={label} className="absolute top-full right-0 z-20 mt-1.5 max-h-[60dvh] w-84 max-w-full space-y-4 overflow-y-auto rounded-card bg-card p-4 shadow-float">{children}</div>}
    </div>
  )
}

const VIEWS: { id: ViewName; label: string }[] = [
  { id: 'corner', label: 'Start view' },
  { id: 'iso', label: 'Isometric' },
  { id: 'top', label: 'Top' },
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
]
const AXES: { value: Cut['axis']; label: string }[] = [
  { value: 'x', label: 'Left to right' },
  { value: 'y', label: 'Front to back' },
  { value: 'z', label: 'Height' },
]

/** How far a cut can travel along an axis, in millimetres. */
function cutRange(axis: Cut['axis'], floor: Floor, floors: readonly Floor[]): [number, number] {
  if (axis === 'z') return [0, levelsOf(floors)[floors.findIndex((f) => f.id === floor.id)]!.elevation + floor.height + 200]
  const { minX, maxX, minY, maxY } = floorBounds(floor)
  return axis === 'x' ? [minX - 200, maxX + 200] : [minY - 200, maxY + 200]
}
const middleCut = (axis: Cut['axis'], floor: Floor, floors: readonly Floor[]): Cut => {
  const [from, to] = cutRange(axis, floor, floors)
  return { axis, at: Math.round((from + to) / 2), flip: axis === 'x' }
}

interface ViewOptionsProps {
  floor: Floor
  floors: readonly Floor[]
  look: (from: ViewName) => void
  parallel: boolean
  setParallel: (on: boolean) => void
  style: FaceStyle
  setStyle: (style: FaceStyle) => void
  cut: Cut | null
  setCut: (cut: Cut | null) => void
}

export function ViewOptions({ floor, floors, look, parallel, setParallel, style, setStyle, cut, setCut }: ViewOptionsProps) {
  return (
    <>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Look from</h3>
        <div className="grid grid-cols-3 gap-1.5">{VIEWS.map((v) => <Button key={v.id} size="sm" onClick={() => look(v.id)}>{v.label}</Button>)}</div>
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Camera</h3>
        <Tabs label="Camera" value={parallel ? 'parallel' : 'perspective'} onChange={(v) => setParallel(v === 'parallel')} options={[{ value: 'perspective', label: 'Perspective' }, { value: 'parallel', label: 'Parallel' }]} />
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Face style</h3>
        <Tabs label="Face style" value={style} onChange={setStyle} options={[{ value: 'shaded', label: 'Shaded' }, { value: 'lines', label: 'Hidden line' }, { value: 'wire', label: 'Wireframe' }]} />
      </section>
      <Button size="sm" className="w-full" onClick={() => setCut(cut ? null : middleCut('y', floor, floors))}>{cut ? 'Remove section cut' : 'Add section cut'}</Button>
    </>
  )
}

/** Controls of the running cut, next to the model so the effect is visible while sliding. */
export function CutBar({ cut, setCut, floor, floors }: { cut: Cut; setCut: (cut: Cut | null) => void; floor: Floor; floors: readonly Floor[] }) {
  const [from, to] = cutRange(cut.axis, floor, floors)
  return (
    <div role="group" aria-label="Section cut" className="flex flex-wrap items-center gap-2 rounded-2xl bg-card p-2 shadow-card">
      <Tabs label="Cut direction" value={cut.axis} onChange={(axis) => setCut(middleCut(axis, floor, floors))} options={AXES} />
      <input type="range" aria-label="Cut position" min={from} max={to} step={10} value={cut.at} onChange={(e) => setCut({ ...cut, at: Number(e.target.value) })} className="min-w-28 flex-1 accent-accent" />
      <span className="w-16 text-right text-xs font-semibold tabular">{meters(cut.at - (cut.axis === 'z' ? 0 : from))}</span>
      <Button size="sm" onClick={() => setCut({ ...cut, flip: !cut.flip })}>Flip</Button>
      <Button size="icon-sm" variant="ghost" aria-label="Remove section cut" onClick={() => setCut(null)}><X aria-hidden className="size-4" /></Button>
    </div>
  )
}
