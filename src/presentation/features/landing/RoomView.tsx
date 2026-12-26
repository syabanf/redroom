import { useEffect, useRef, useState } from 'react'
import { Glasses, LogOut, RotateCcw, RotateCw, Smartphone, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { DetailCard } from '../../three/DetailCard'
import { canEnterVr } from '../../three/vr'
import { GLASS_BUTTON, GLASS_RED_BUTTON } from './parts'
import { SPOTS, type Spot } from './room'
import { openRoom, type RoomScene } from './roomScene'

const QUARTER = Math.PI / 6

/** Inside the house: a full turn of the living room where every object and wall answers to a click. */
export default function RoomView({ active, onLeave }: { active: boolean; onLeave: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const dots = useRef(new Map<string, HTMLButtonElement>())
  const scene = useRef<RoomScene | null>(null)
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const [ready, setReady] = useState(false)
  const [spot, setSpot] = useState<Spot | null>(null)
  const [noHeadset, setNoHeadset] = useState(false)
  const [split, setSplit] = useState(false)

  useEffect(() => {
    let live = true
    openRoom(canvas.current!, ({ id }, x, y, ahead) => {
      const dot = dots.current.get(id)
      if (!dot) return
      dot.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
      dot.style.visibility = ahead ? '' : 'hidden'
    }).then((opened) => {
      if (!live) return opened.dispose()
      scene.current = opened
      setReady(true)
    }).catch(() => {
      // Without the picture the last frame of the flight stays on screen.
    })
    return () => {
      live = false
      scene.current?.dispose()
      scene.current = null
    }
  }, [])
  const leaveSplit = () => {
    void scene.current?.split(false)
    setSplit(false)
  }
  useEffect(() => {
    if (!split) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && leaveSplit()
    addEventListener('keydown', onKey)
    // The page's own menu would cover both eyes.
    document.documentElement.dataset.split = 'true'
    return () => {
      delete document.documentElement.dataset.split
      removeEventListener('keydown', onKey)
    }
  }, [split])

  const startVr = async () => {
    setSpot(null)
    try {
      if (await canEnterVr()) await scene.current!.enterVr()
      else setNoHeadset(true)
    } catch {
      setNoHeadset(true)
    }
  }

  return (
    <div inert={!active} className={cn('inset-0 overflow-hidden transition-opacity duration-500', split ? 'fixed z-[60] bg-black' : 'absolute', active && ready ? 'opacity-100' : 'pointer-events-none opacity-0')}>
      <canvas
        ref={canvas}
        role="img"
        aria-label="Living room, all the way around"
        className="absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          press.current = { x: e.clientX, y: e.clientY, moved: false }
        }}
        onPointerMove={(e) => {
          const from = press.current
          if (!from || (!from.moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 5)) return
          scene.current?.drag(e.clientX - from.x, e.clientY - from.y)
          press.current = { x: e.clientX, y: e.clientY, moved: true }
        }}
        onPointerUp={(e) => {
          const from = press.current
          press.current = null
          if (!from || from.moved) return
          if (split) return scene.current?.ask()
          const box = e.currentTarget.getBoundingClientRect()
          setSpot(scene.current?.hit(e.clientX - box.left, e.clientY - box.top) ?? null)
        }}
        onPointerCancel={() => {
          press.current = null
        }}
      />
      {split ? (
        <>
          {[25, 75].map((x) => <span key={x} aria-hidden className="pointer-events-none absolute top-1/2 size-2 -translate-1/2 rounded-full bg-white ring-2 ring-black/40" style={{ left: `${x}%` }} />)}
          <button type="button" aria-label="Leave split view" onClick={leaveSplit} className="absolute top-4 left-1/2 grid size-11 -translate-x-1/2 cursor-pointer place-items-center rounded-full bg-black/60 text-white"><X aria-hidden className="size-5" /></button>
        </>
      ) : (
        <>
          {SPOTS.map((s) => (
            <button key={s.id} ref={(el) => {
              if (el) dots.current.set(s.id, el)
              else dots.current.delete(s.id)
            }} type="button" aria-label={`${s.title}, details`} aria-pressed={spot?.id === s.id} onClick={() => setSpot(s)} className="group absolute top-0 left-0 grid size-11 cursor-pointer place-items-center rounded-full">
              <span className={cn('size-3.5 rounded-full ring-4 transition-transform group-hover:scale-125', spot?.id === s.id ? 'bg-accent ring-white' : 'bg-white ring-white/35')} />
            </button>
          ))}
          {spot && <div className="pointer-events-none absolute inset-x-0 top-8 bottom-0 *:pointer-events-auto lg:right-5"><DetailCard detail={spot} onClose={() => setSpot(null)} /></div>}
          <div className="absolute inset-x-4 bottom-6 flex flex-col items-center gap-3">
            <p className="rounded-full bg-black/55 px-4 py-2 text-center text-sm text-white">Drag to look around. Click any object, wall or floor.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" aria-label="Look left" onClick={() => scene.current?.turn(QUARTER)} className={GLASS_BUTTON}><RotateCcw aria-hidden className="size-4" /></button>
              <button type="button" onClick={onLeave} className={GLASS_BUTTON}><LogOut aria-hidden className="size-4" />Back outside</button>
              <button type="button" onClick={startVr} className={GLASS_RED_BUTTON}><Glasses aria-hidden className="size-4" />VR</button>
              <button type="button" aria-label="Look right" onClick={() => scene.current?.turn(-QUARTER)} className={GLASS_BUTTON}><RotateCw aria-hidden className="size-4" /></button>
            </div>
          </div>
          {noHeadset && (
            <div role="dialog" aria-label="VR options" className="absolute top-1/2 left-1/2 w-[min(24rem,calc(100%-2rem))] -translate-1/2 rounded-2xl bg-card p-5 text-fg shadow-float">
              <p className="text-lg font-semibold">No VR headset found</p>
              <p className="mt-1 text-sm text-body">With a headset, open this page in its own browser over https and press VR again. With a phone, put it in a cardboard viewer and use the split view.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" autoFocus onClick={async () => {
                  setNoHeadset(false)
                  await scene.current?.split(true)
                  setSplit(true)
                }} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-dark"><Smartphone aria-hidden className="size-4" />Split view</button>
                <button type="button" onClick={() => setNoHeadset(false)} className="min-h-11 cursor-pointer rounded-lg px-4 text-sm font-semibold hover:bg-raised">Close</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
