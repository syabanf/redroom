import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { prefersReducedMotion } from '../../ui/animate'
import { GROWTH, picture } from './content'
import { followScroll } from './motion'
import { Bracket } from './parts'

const FRAMES = 48
const SIZE = { width: 1280, height: 800 }

/** Scrolling plays rendered frames of one apartment: from its flat plan to furnished rooms. */
export function GrowingPlan() {
  const section = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [step, setStep] = useState(() => (prefersReducedMotion() ? GROWTH.length - 1 : 0))

  useEffect(() => {
    const root = section.current!
    const pen = canvas.current!.getContext('2d')!
    const still = prefersReducedMotion()
    const frames: HTMLImageElement[] = []
    let wanted = still ? FRAMES - 1 : 0
    const draw = () => {
      // Until the wanted frame has arrived, the nearest earlier one stands in.
      const frame = frames.slice(0, wanted + 1).findLast((f) => f.complete && f.naturalWidth)
      if (!frame) return
      pen.clearRect(0, 0, SIZE.width, SIZE.height)
      pen.drawImage(frame, 0, 0, SIZE.width, SIZE.height)
    }
    const near = new IntersectionObserver((seen) => {
      if (!seen.some((s) => s.isIntersecting)) return
      near.disconnect()
      for (let i = 0; i < FRAMES; i++) {
        const frame = (frames[i] = new Image())
        frame.onload = draw
        if (!still || i === wanted) frame.src = picture(`grow/${String(i).padStart(2, '0')}`)
      }
    }, { rootMargin: '100% 0px' })
    near.observe(root)
    const unfollow = still ? undefined : followScroll(root, (progress) => {
      wanted = Math.round(progress * (FRAMES - 1))
      draw()
      setStep(GROWTH.findLastIndex((g) => progress >= g.from))
    })
    return () => {
      near.disconnect()
      unfollow?.()
    }
  }, [])

  return (
    <section ref={section} id="plan" className="relative motion-safe:h-[340dvh]">
      <div className="sticky top-0 flex h-dvh min-h-[34rem] flex-col justify-center gap-6 overflow-hidden pt-20 pb-6 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-center">
        <span aria-hidden className="absolute top-1/2 left-1/3 -z-0 size-[60vmin] -translate-1/2 rounded-full bg-accent/15 blur-[120px]" />
        <h2 className="sr-only">A plan becomes rooms</h2>
        <canvas ref={canvas} {...SIZE} role="img" aria-label="An apartment plan that grows into furnished 3D rooms" className="relative min-h-0 w-full max-lg:flex-1 max-lg:object-contain lg:max-h-[86dvh] lg:object-contain" />
        <ol className="relative grid gap-1 lg:gap-3">
          {GROWTH.map((g, i) => (
            <li key={g.title} aria-current={i === step ? 'step' : undefined} className={cn('border-l-2 py-1 pl-4 transition-colors duration-500', i <= step ? 'border-accent' : 'border-line-strong')}>
              <span className={cn('block text-xl font-light transition-colors duration-500 lg:text-3xl', i === step ? 'text-fg' : 'text-fg/45')}>{g.title}</span>
              <span className={cn('grid transition-[grid-template-rows,opacity] duration-500', i === step ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}><span className="overflow-hidden text-sm text-body">{g.text}</span></span>
            </li>
          ))}
          <li className="mt-2 list-none"><Bracket>Sample apartment</Bracket></li>
        </ol>
      </div>
    </section>
  )
}
