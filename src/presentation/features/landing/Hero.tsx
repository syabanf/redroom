import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { DoorOpen, RotateCcw, RotateCw } from 'lucide-react'
import { cn } from '@/lib/cn'
import { currentTier } from '../../three/quality'
import { prefersReducedMotion } from '../../ui/animate'
import { picture } from './content'
import { startTour, type HouseTour } from './houseTour'
import { GLASS_BUTTON, GLASS_RED_BUTTON } from './parts'

const RoomView = lazy(() => import('./RoomView'))

const SCRIPT = "font-['Pinyon_Script'] text-[1.12em] normal-case"
/** Paints the letters and leaves room for the script's long strokes, which a text background would cut off. The parent is a flex column, so the negative margins add up. */
const LINE = 'block bg-clip-text px-[.3em] pt-[.42em] -mt-[.42em] pb-[.24em] -mb-[.24em] text-transparent'

/** The headline ends at the roof: 28.75vw is the part of the picture below it. */
function Headline({ paint, className, ...rest }: { paint: string; className?: string } & React.ComponentProps<'span'>) {
  return (
    <span {...rest} className={cn("flex flex-col px-4 text-center font-['Instrument_Serif'] text-[clamp(2.4rem,min(13.5vw,(100dvh-28.75vw-5.5rem)/3),9rem)] leading-[.82] tracking-tight uppercase [perspective:900px]", className)}>
      <span data-line className={cn(LINE, paint)}><span className={SCRIPT}>Homes</span> with</span>{' '}
      <span data-line className={cn(LINE, paint)}>a clear price</span>{' '}
      <span data-line className={cn(LINE, paint)}>from the <span className={SCRIPT}>Plan</span></span>
    </span>
  )
}

/** The first screen: a house to turn by dragging. Scrolling brings the evening and flies through the glass into the living room. */
export function Hero() {
  const root = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const tour = useRef<HouseTour | null>(null)
  const drag = useRef<number | null>(null)
  const [near, setNear] = useState(false)
  const [inside, setInside] = useState(false)
  useEffect(() => {
    const started = startTour({ root: root.current!, canvas: canvas.current!, still: prefersReducedMotion(), light: currentTier() === 'light', onNear: () => setNear(true), onInside: setInside })
    tour.current = started
    return () => started.stop()
  }, [])

  return (
    <section ref={root} data-hero className="group/hero relative [--copy:1] [--night:0] motion-safe:h-[460dvh]">
      <div className="sticky top-0 isolate flex h-dvh min-h-[34rem] flex-col overflow-hidden bg-linear-to-b from-[#dfe2e6] to-[#eeedeb]">
        <span aria-hidden className="absolute inset-0 bg-[radial-gradient(1.5px_1.5px_at_12%_18%,#fff,transparent),radial-gradient(1px_1px_at_28%_9%,#fff,transparent),radial-gradient(1.5px_1.5px_at_71%_14%,#fff,transparent),radial-gradient(1px_1px_at_83%_26%,#fff,transparent),radial-gradient(1px_1px_at_91%_8%,#fff,transparent),radial-gradient(1px_1px_at_44%_6%,#fff,transparent),linear-gradient(#070b1d,#2a2145_38%,#a4482f_62%)] opacity-(--night)" />
        <h1 data-headline className="relative pt-[5.5rem] opacity-(--copy)">
          <Headline paint="bg-linear-to-b from-[#7d0a0a] to-[#c0402f]" />
          <Headline aria-hidden paint="bg-linear-to-b from-[#fff3df] to-[#ffb77a]" className="absolute inset-x-0 top-[5.5rem] opacity-(--night)" />
        </h1>
        <div
          className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = e.clientX
          }}
          onPointerMove={(e) => {
            if (drag.current === null) return
            tour.current?.drag(e.clientX - drag.current)
            drag.current = e.clientX
          }}
          onPointerUp={() => {
            drag.current = null
          }}
          onPointerCancel={() => {
            drag.current = null
          }}
        >
          <div data-house className="absolute inset-0 origin-bottom">
            <canvas ref={canvas} role="img" aria-label="Two-storey house with a grass roof on a hillside" className="peer absolute inset-0 size-full" />
            <img src={picture('house-day')} alt="" draggable={false} fetchPriority="high" className="absolute inset-0 size-full object-cover object-bottom peer-data-[drawn]:hidden" />
          </div>
        </div>
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-black/70 to-transparent opacity-(--copy)" />
        <div inert={inside} className="pointer-events-none relative mt-auto flex flex-col gap-5 p-6 text-white opacity-(--copy) group-data-[flying=true]/hero:invisible sm:flex-row sm:items-end sm:justify-between lg:p-8">
          <p data-arrive className="max-w-xs text-base font-medium">We design your rooms, price every item and guide the build from one 3D model.</p>
          <div data-arrive className="pointer-events-auto flex flex-wrap items-center gap-2 sm:justify-end">
            <button type="button" aria-label="Rotate left" onClick={() => tour.current?.rotate(-6)} className={GLASS_BUTTON}><RotateCcw aria-hidden className="size-4" /></button>
            <button type="button" onClick={() => tour.current?.travel(true)} className={GLASS_RED_BUTTON}><DoorOpen aria-hidden className="size-4" />Step inside</button>
            <button type="button" aria-label="Rotate right" onClick={() => tour.current?.rotate(6)} className={GLASS_BUTTON}><RotateCw aria-hidden className="size-4" /></button>
            <p className="w-full text-sm text-white/85 sm:text-right">Drag to turn the house, scroll to walk in</p>
          </div>
        </div>
        {near && <Suspense><RoomView active={inside} onLeave={() => tour.current?.travel(false)} /></Suspense>}
      </div>
    </section>
  )
}
