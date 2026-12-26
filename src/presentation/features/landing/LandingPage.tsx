import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/pinyon-script/latin-400.css'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUp, Minus, Phone, Plus } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Wordmark } from '../../ui/BrandMark'
import { AppTour } from './AppTour'
import { APP_MENUS, picture, SERVICES, STAGES } from './content'
import { GrowingPlan } from './GrowingPlan'
import { Hero } from './Hero'
import { animateLanding } from './motion'
import { BigTitle, Bracket, SOFT_BUTTON, PANEL, Photo, RED_BUTTON } from './parts'
import { TopMenu } from './TopMenu'

/** Cut corners, as on a drawing sheet. */
const CUT = {
  topRight: '[clip-path:polygon(0_0,calc(100%-3rem)_0,100%_2rem,100%_100%,0_100%)]',
  ends: '[clip-path:polygon(4rem_0,100%_0,100%_calc(100%-2.5rem),calc(100%-4rem)_100%,0_100%,0_2.5rem)]',
  bottom: '[clip-path:polygon(0_0,100%_0,100%_calc(100%-1.5rem),calc(100%-2rem)_100%,2rem_100%,0_calc(100%-1.5rem))]',
}

function Studio() {
  return (
    <section id="studio" className="scroll-mt-6 pt-20 lg:pt-28">
      <BigTitle first="Interior" rest="studio" />
      <ul className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {SERVICES.map((s) => (
          <li key={s.id} data-reveal className="relative grid min-h-14 place-items-center border-y border-dashed border-line-strong text-center">
            {['-top-1 left-0', '-top-1 right-0', '-bottom-1 left-0', '-bottom-1 right-0'].map((spot) => <span key={spot} aria-hidden className={cn('absolute size-2 rounded-full bg-line-strong', spot)} />)}
            <Bracket>{s.name}</Bracket>
          </li>
        ))}
      </ul>
      <div className="grid gap-4 md:grid-cols-2 lg:h-[34rem] lg:grid-cols-4">
        <div data-reveal className="h-72 md:h-full lg:min-h-0"><Photo name="living" alt="Living and dining room" className={cn('h-full', CUT.topRight)} /></div>
        <div data-reveal className="flex flex-col gap-4 lg:min-h-0">
          <p className={cn(PANEL, 'p-5 text-sm text-body')}><span className="mb-3 block"><Bracket>One model</Bracket></span>Walls, furniture, pipes and cables sit in the same model, so every drawing and price agrees.</p>
          <Photo name="kitchen" alt="Kitchen with custom cabinets" className={cn('h-52 lg:h-auto lg:min-h-0 lg:flex-1', CUT.bottom)} />
        </div>
        <div data-reveal className="flex flex-col gap-4 lg:min-h-0">
          <Photo name="mep" alt="3D model with pipe and cable routes" className={cn('h-52 lg:h-auto lg:min-h-0 lg:flex-1', CUT.topRight)} />
          <p className={cn(PANEL, 'p-5 text-sm text-body')}><span className="mb-3 block"><Bracket>One price</Bracket></span>The budget updates with every design change. You approve the design and its price together.</p>
          <div className="flex flex-wrap gap-2">
            <a href="#process" className={SOFT_BUTTON}>How we work</a>
            <a href="#contact" className={RED_BUTTON}>Contact us</a>
          </div>
        </div>
        <div data-reveal className="flex flex-col gap-4 lg:min-h-0">
          <Photo name="bedroom" alt="Bedroom" className={cn('h-52 lg:h-auto lg:min-h-0 lg:flex-1', CUT.bottom)} />
          <Photo name="study" alt="Study" className="h-52 lg:h-auto lg:min-h-0 lg:flex-1" />
        </div>
      </div>
    </section>
  )
}

/** A room drawn as a wire box. */
const WireBox = () => (
  <svg viewBox="0 0 200 110" aria-hidden className="mb-8 w-44 fill-accent stroke-fg/70" strokeWidth={1}>
    <path d="M1 1h142l56 34v74H57L1 72z" />
    <path fill="none" d="M57 35h142M57 35v74M57 35 1 1M143 1v71M143 72H1M143 72l56 37" />
  </svg>
)

function Services({ open, onOpen }: { open: string | null; onOpen: (id: string | null) => void }) {
  return (
    <section id="services" className="scroll-mt-6 pt-24 lg:pt-36">
      <BigTitle first="Design" rest="services" text="Four kinds of work. Pick one, or combine them in a single project." />
      <ul className="space-y-2">
        {SERVICES.map((s, i) => {
          const shown = open === s.id
          return (
            <li key={s.id} data-reveal className={cn('rounded-lg p-5 transition-colors lg:p-8', shown ? 'bg-card shadow-card' : 'hover:bg-card/60')}>
              <h3>
                <button type="button" aria-expanded={shown} aria-controls={`service-${s.id}`} onClick={() => onOpen(shown ? null : s.id)} className="grid w-full cursor-pointer grid-cols-[1fr_auto] gap-x-4 gap-y-3 text-left lg:grid-cols-[calc(33%-2rem)_1fr_auto]">
                  <span className="max-lg:col-span-2"><Bracket>Service 0{i + 1}</Bracket></span>
                  <span><span className="block text-2xl lg:text-3xl">{s.name}</span><span className="mt-2 block max-w-md text-sm font-normal text-body">{s.text}</span></span>
                  <span className="grid size-11 place-items-center rounded-lg bg-control">{shown ? <Minus aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}</span>
                </button>
              </h3>
              {shown && (
                <div id={`service-${s.id}`} className="mt-8 animate-rise lg:ml-[calc(33%-1rem)]">
                  <WireBox />
                  <ul className="grid gap-5 sm:grid-cols-3">
                    {s.points.map((p, n) => (
                      <li key={p.title}>
                        <span className="text-xs text-muted tabular">[0{n + 1}]</span>
                        <p className="mt-1 mb-3">{p.title}</p>
                        <Photo name={p.image} className="aspect-[4/3]" />
                        <p className="mt-2 text-xs text-body">{p.text}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Process() {
  const [index, setIndex] = useState(0)
  const stage = STAGES[index]!
  const move = (step: number) => setIndex((index + step + STAGES.length) % STAGES.length)
  return (
    <section id="process" className="scroll-mt-6 pt-24 lg:pt-36">
      <BigTitle first="How" rest="we work" text="Five stages, from the first conversation to the keys." />
      <div data-reveal className="mb-3"><Bracket>Stage 0{index + 1}</Bracket></div>
      <div className="relative">
        <div className={cn('relative isolate h-[26rem] overflow-hidden bg-[#d9d6d2] lg:h-[34rem]', CUT.ends)}>
          <img key={stage.image} src={picture(stage.image)} alt="" className="absolute inset-0 -z-10 size-full animate-settle object-cover" />
          <span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/20 to-transparent" />
          <div aria-live="polite" className="absolute inset-x-6 bottom-6 max-w-lg text-white lg:inset-x-10 lg:bottom-10">
            <h3 className="text-2xl lg:text-4xl">{stage.title}</h3>
            <p className="mt-2 text-sm text-white/85 lg:text-base">{stage.text}</p>
          </div>
        </div>
        <div className="absolute top-4 right-4 flex rounded-lg bg-black/70 text-white">
          <button type="button" aria-label="Previous stage" onClick={() => move(-1)} className="grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-white/15"><ArrowLeft aria-hidden className="size-4" /></button>
          <button type="button" aria-label="Next stage" onClick={() => move(1)} className="grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-white/15"><ArrowRight aria-hidden className="size-4" /></button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2">
        {STAGES.map((s, i) => <button key={s.title} type="button" aria-label={`Stage ${i + 1}, ${s.title}`} aria-pressed={i === index} onClick={() => setIndex(i)} className="cursor-pointer py-3"><span className={cn('block h-1 rounded-full transition-colors', i === index ? 'bg-accent' : 'bg-line-strong')} /></button>)}
      </div>
    </section>
  )
}

function Contact({ company }: { company: { name: string; address: string; phone: string } | null }) {
  return (
    <footer id="contact" className="scroll-mt-6 pt-24 lg:pt-36">
      <div className="grid gap-10 border-t border-line pt-10 lg:grid-cols-[33%_1fr]">
        <div className="flex flex-col items-start justify-between gap-8">
          <p className="text-2xl leading-snug">From floor plan<br />to finished home,<br /><span className="text-fg/45">with the price in view</span></p>
          <a href="#top" className={SOFT_BUTTON}><ArrowUp aria-hidden className="size-4" />Back to top</a>
        </div>
        <div>
          <h2 data-reveal className="max-w-2xl text-3xl leading-snug font-light lg:text-4xl">Tell us about the room you want to change. Bring the floor plan if you have one. A photo of the paper works too.</h2>
          <div className="mt-8 flex flex-wrap gap-2">
            {company?.phone && <a href={`tel:${company.phone.replace(/[^\d+]/g, '')}`} className={RED_BUTTON}><Phone aria-hidden className="size-4" />Call the studio</a>}
            <Link to="/login" className={SOFT_BUTTON}>Client login</Link>
          </div>
          {company && (
            <address className="mt-10 space-y-1 text-sm text-body not-italic">
              <Bracket>Address</Bracket>
              <p className="pt-2 font-semibold text-fg">{company.name}</p>
              <p>{company.address}</p>
              <p className="tabular">{company.phone}</p>
            </address>
          )}
        </div>
      </div>
      <Wordmark className="mt-16 h-auto w-full text-fg" />
    </footer>
  )
}

/** Large words and pictures that slide sideways as the page scrolls. */
const Strip = () => (
  <div aria-hidden className="overflow-hidden pt-24 [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)] lg:pt-36">
    <div data-strip className="flex w-max items-center gap-6 text-[clamp(3rem,9vw,8rem)] leading-none font-light tracking-tighter whitespace-nowrap uppercase lg:gap-10">
      {[['Plan', 'study'], ['Material', 'kitchen'], ['Furniture', 'living'], ['Pipes', 'mep'], ['Price', 'bedroom'], ['Handover', 'house-day']].map(([word, image], i) => (
        <span key={word} className="flex items-center gap-6 lg:gap-10"><span className={cn(i % 2 === 1 && 'text-fg/45')}>{word}</span><img src={picture(image!)} alt="" loading="lazy" className="h-[.8em] w-[1.7em] rounded-full bg-[#2a2145] object-cover object-bottom" /></span>
      ))}
    </div>
  </div>
)

/** The studio's public page: what it does, how it works, what the app looks like and how to reach it. */
export function LandingPage() {
  const { settings } = useServices()
  const { data: company } = useResource('landing-company', settings.get)
  const [menu, setMenu] = useState<string>(APP_MENUS[0].id)
  const [service, setService] = useState<string | null>(SERVICES[0]!.id)
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => animateLanding(root.current!), [])
  useEffect(() => {
    document.documentElement.classList.add('scroll-smooth')
    return () => document.documentElement.classList.remove('scroll-smooth')
  }, [])
  return (
    <div id="top" ref={root} lang="en">
      <TopMenu phone={company?.phone} onPick={(panel, id) => (panel === 'app' ? setMenu(id) : setService(id))} />
      <Hero />
      <main className="relative bg-canvas px-4 pb-6 text-fg sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[96rem]">
          <GrowingPlan />
          <Studio />
          <AppTour active={menu} onChange={setMenu} />
          <Strip />
          <Services open={service} onOpen={setService} />
          <Process />
          <Contact company={company} />
        </div>
      </main>
    </div>
  )
}
