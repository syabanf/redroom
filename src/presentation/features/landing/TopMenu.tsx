import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Menu, Phone, X } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import { ThemeToggle } from '../../ui/ThemeToggle'
import { BrandMark, Wordmark } from '../../ui/BrandMark'
import { APP_MENUS, picture, SERVICES } from './content'

/** A menu that opens a panel of pictures: the app's screens or the studio's services. */
const PANELS = {
  app: { label: 'App', items: APP_MENUS },
  services: { label: 'Services', items: SERVICES.map((s) => ({ id: s.id, name: s.name, text: s.text, image: s.points[0]!.image })) },
} as const
type Panel = keyof typeof PANELS

const PILL = 'flex min-h-10 cursor-pointer items-center gap-1 rounded-full px-4 transition-colors hover:bg-card'

export function TopMenu({ phone, onPick }: { phone?: string; onPick: (panel: Panel, id: string) => void }) {
  const [open, setOpen] = useState<Panel | 'all' | null>(null)
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !nav.current?.contains(e.target as Node)) setOpen(null)
    }
    addEventListener('keydown', close)
    addEventListener('pointerdown', close)
    return () => {
      removeEventListener('keydown', close)
      removeEventListener('pointerdown', close)
    }
  }, [open])
  const close = () => setOpen(null)
  const shown = open === 'all' ? (['app', 'services'] as const) : open ? [open] : []
  return (
    <nav ref={nav} aria-label="Main menu" onPointerLeave={(e) => { if (e.pointerType === 'mouse' && open !== 'all') close() }} className="fixed inset-x-0 top-0 z-50 p-4 in-data-split:hidden text-fg lg:px-8 lg:py-6">
      <div className="flex items-center justify-between gap-3">
        <Link to="/welcome" aria-label="Redroom" onClick={() => scrollTo({ top: 0 })} className="flex items-center gap-2.5 rounded-2xl bg-card/80 p-1 backdrop-blur-md sm:pr-4"><BrandMark className="size-10" /><Wordmark className="h-4 max-sm:hidden" /></Link>
        <div className="flex items-center gap-1 rounded-full bg-card/80 p-1 text-sm font-medium backdrop-blur-md">
          {(Object.keys(PANELS) as Panel[]).map((key) => (
            <button key={key} type="button" aria-expanded={open === key} onClick={() => setOpen(key)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(key) }} className={cn(PILL, 'max-md:hidden', open === key && 'bg-card')}>
              {PANELS[key].label}<ChevronDown aria-hidden className={cn('size-4 transition-transform', open === key && 'rotate-180')} />
            </button>
          ))}
          <a href="#process" onClick={close} className={cn(PILL, 'max-md:hidden')}>Process</a>
          <a href="#contact" onClick={close} className={cn(PILL, 'max-md:hidden')}>Contact</a>
          <Link to="/login" className="flex min-h-10 items-center rounded-full bg-accent px-5 font-semibold text-white transition-colors hover:bg-accent-dark">Log in</Link>
        </div>
        <div className="flex gap-2">
          <ThemeToggle className="rounded-full bg-card/80 backdrop-blur-md" />
          {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${phone}`} className="grid size-11 place-items-center rounded-full bg-card/80 backdrop-blur-md transition-colors hover:bg-card max-md:hidden"><Phone aria-hidden className="size-4" /></a>}
          <button type="button" aria-expanded={open === 'all'} aria-label={open === 'all' ? 'Close menu' : 'Open menu'} onClick={() => setOpen(open === 'all' ? null : 'all')} className="grid size-11 cursor-pointer place-items-center rounded-full bg-card/80 backdrop-blur-md md:hidden">{open === 'all' ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}</button>
        </div>
      </div>
      {open && (
        // The padding bridges the gap, so the pointer stays inside on its way down.
        <div key={open} className="mx-auto max-w-5xl animate-rise pt-3">
          <div className="max-h-[calc(100dvh-6rem)] space-y-5 overflow-y-auto rounded-3xl bg-card p-4 shadow-float">
            {shown.map((key) => (
              <div key={key}>
                {open === 'all' && <p className="mb-2 px-2 text-sm font-semibold">{PANELS[key].label}</p>}
                <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  {PANELS[key].items.map((item) => (
                    <li key={item.id}>
                      <a href={`#${key}`} onClick={() => { onPick(key, item.id); close() }} className="group block h-full rounded-2xl p-2 transition-colors hover:bg-raised">
                        <span className="block overflow-hidden rounded-xl bg-raised"><img src={picture(item.image)} alt="" className="aspect-[16/10] w-full object-cover object-top transition-transform duration-500 group-hover:scale-110" /></span>
                        <span className="mt-2 block text-sm font-semibold">{item.name}</span>
                        <span className="mt-0.5 block text-xs text-muted max-sm:hidden">{item.text}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {open === 'all' && (
              <div className="flex gap-2 border-t border-line pt-3 text-sm font-semibold">
                <a href="#process" onClick={close} className="flex min-h-11 items-center rounded-full px-4">Process</a>
                <a href="#contact" onClick={close} className="flex min-h-11 items-center rounded-full px-4">Contact</a>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  )
}
