import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import { useSize } from '../../hooks/useSize'
import { Button } from '../../ui/Button'

interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** A drawing that zooms with the wheel and pans by dragging. `children` receive how many mm one pixel covers. */
export function Sheet({ box, label, children, onPickNothing }: { box: Box; label: string; children: (zoom: number) => ReactNode; onPickNothing: () => void }) {
  const [frame, size] = useSize<HTMLDivElement>()
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  /** The browser still sends a click when a pan ends. */
  const panned = useRef(false)
  const zoom = size.width ? Math.max(box.width / size.width, box.height / size.height) / view.scale : 1
  const [width, height] = [size.width * zoom, size.height * zoom]
  const [x, y] = [box.x + box.width / 2 + view.x - width / 2, box.y + box.height / 2 + view.y - height / 2]

  /** Scales around a point given as offsets from the middle, in pixels. */
  const scaleBy = (k: number, dx = 0, dy = 0) => setView((v) => {
    const scale = Math.min(30, Math.max(0.4, v.scale * k))
    const shift = zoom * (1 - v.scale / scale)
    return { x: v.x + dx * shift, y: v.y + dy * shift, scale }
  })
  const latest = useRef(scaleBy)
  useEffect(() => {
    latest.current = scaleBy
  })
  useEffect(() => {
    const el = frame.current!
    // React listens to the wheel passively, which would scroll the page too.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      latest.current(Math.exp(-e.deltaY * 0.002), e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [frame])

  return (
    <div ref={frame} className="absolute inset-0 overflow-hidden">
      {size.width > 0 && (
        <svg role="img" aria-label={label} viewBox={`${x} ${y} ${width} ${height}`} className="size-full cursor-grab touch-none select-none active:cursor-grabbing"
          onPointerDown={(e) => {
            panned.current = false
            drag.current = { x: e.clientX, y: e.clientY, moved: false }
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d) return
            const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
            if (!d.moved && Math.hypot(dx, dy) < 4) return
            if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId)
            panned.current = true
            drag.current = { x: e.clientX, y: e.clientY, moved: true }
            setView((v) => ({ ...v, x: v.x - dx * zoom, y: v.y - dy * zoom }))
          }}
          onPointerUp={() => {
            drag.current = null
          }}
          onClick={(e) => e.target === e.currentTarget && !panned.current && onPickNothing()}
        >
          {children(zoom)}
        </svg>
      )}
      <div className="absolute right-2 bottom-2 flex gap-1">
        <Button size="icon-sm" variant="card" aria-label="Zoom out" onClick={() => scaleBy(0.8)}><Minus aria-hidden className="size-4" /></Button>
        <Button size="icon-sm" variant="card" aria-label="Zoom in" onClick={() => scaleBy(1.25)}><Plus aria-hidden className="size-4" /></Button>
        <Button size="icon-sm" variant="card" aria-label="Fit to screen" onClick={() => setView({ x: 0, y: 0, scale: 1 })}><Maximize aria-hidden className="size-4" /></Button>
      </div>
    </div>
  )
}

/** Tag at the end of a grid line. */
export function Bubble({ x, y, zoom, children }: { x: number; y: number; zoom: number; children: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${zoom})`} className="pointer-events-none">
      <circle r={11} className="fill-card stroke-fg" />
      <text textAnchor="middle" dy="0.36em" className="fill-fg text-[11px] font-semibold">{children}</text>
    </g>
  )
}
