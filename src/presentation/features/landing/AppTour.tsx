import { useState } from 'react'
import { Box, ChartColumn, FileText, Layers, Pause, Play, Receipt, Sofa, UserRound, Wallet, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import { prefersReducedMotion } from '../../ui/animate'
import { APP_MENUS, picture } from './content'
import { BigTitle, SOFT_BUTTON, RED_BUTTON } from './parts'

const ICON: Record<(typeof APP_MENUS)[number]['id'], LucideIcon> = { home: ChartColumn, studio: Box, bim: Layers, drawings: FileText, budget: Receipt, catalog: Sofa, finance: Wallet, portal: UserRound }

/** Shows each menu of the app on its own screen and moves on by itself until the reader pauses it. */
export function AppTour({ active, onChange }: { active: string; onChange: (id: string) => void }) {
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  const index = APP_MENUS.findIndex((m) => m.id === active)
  const next = () => onChange(APP_MENUS[(index + 1) % APP_MENUS.length]!.id)
  return (
    <section id="app" className="scroll-mt-16 pt-24 lg:pt-36">
      <BigTitle first="Inside" rest="the app" text="Studio, client and builders work from the same app. Pick a menu to see its screen." />
      <div className="group/tour grid gap-6 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-10">
        <ul className="grid grid-cols-2 content-start gap-2 max-lg:order-2 lg:grid-cols-1">
          {APP_MENUS.map((m) => {
            const Icon = ICON[m.id]
            const on = m.id === active
            return (
              <li key={m.id} data-reveal>
                <button type="button" aria-pressed={on} onClick={() => { onChange(m.id); setPlaying(false) }} className={cn('relative flex min-h-14 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-lg p-3 text-left transition-colors duration-300', on ? 'bg-card shadow-card' : 'hover:bg-card/60')}>
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg transition-colors duration-300', on ? 'bg-accent text-white' : 'bg-control text-muted')}><Icon aria-hidden className="size-4" /></span>
                  <span className={cn('font-medium', !on && 'text-body')}>{m.name}</span>
                  {on && playing && <span aria-hidden onAnimationEnd={next} className="absolute inset-x-0 bottom-0 h-0.5 origin-left animate-fill bg-accent group-focus-within/tour:[animation-play-state:paused] group-hover/tour:[animation-play-state:paused]" />}
                </button>
              </li>
            )
          })}
        </ul>
        <div className="min-w-0 [perspective:1400px]">
          <div data-tilt className="relative overflow-hidden rounded-xl bg-[#1b1d21] p-1.5 shadow-[0_40px_120px_-30px_rgb(209_15_16/.55)] ring-1 ring-white/15 lg:rounded-2xl lg:p-2.5">
            <div className="relative aspect-[16/10] overflow-hidden rounded-lg">
              {APP_MENUS.map((m) => <img key={m.id} src={picture(m.image)} alt={m.id === active ? `${m.name} screen in the Redroom app` : ''} loading="lazy" className={cn('absolute inset-0 size-full object-cover object-top transition-[opacity,scale] duration-700 ease-out', m.id === active ? 'z-10' : 'scale-105 opacity-0')} />)}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-md text-body">{APP_MENUS[index]!.text}</p>
            <div className="flex gap-2">
              <button type="button" aria-label={playing ? 'Pause the menu tour' : 'Play the menu tour'} onClick={() => setPlaying(!playing)} className={cn(SOFT_BUTTON, 'px-3.5')}>{playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}</button>
              <Link to="/login" className={RED_BUTTON}>Open the app</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
