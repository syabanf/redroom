import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { cn } from '@/lib/cn'
import { childrenOf, currentLeaf, isInside, type NavItem } from './nav'
import { useMenu } from './useMenu'

const ITEM = 'relative flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-medium transition-colors focus-visible:-outline-offset-2'
const ACTIVE = 'bg-white/10 text-white before:absolute before:rounded-full before:bg-accent'
const IDLE = 'text-on-ink-muted hover:bg-white/10 hover:text-white'

/** The links under one menu, with block headings where the list has them. */
export function SubLinks({ item, onPick, className }: { item: NavItem; onPick?: () => void; className?: string }) {
  const place = useLocation()
  const leaves = childrenOf(item, place.pathname)
  const current = currentLeaf(leaves, place)
  return (
    <ul className={className}>
      {leaves.map((leaf) => (
        <li key={leaf.label}>
          {leaf.head && <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wider text-on-ink-muted uppercase">{leaf.head}</p>}
          <Link to={leaf.to} onClick={onPick} aria-current={leaf === current ? 'page' : undefined} className="flex min-h-9 items-center rounded-xl px-3 text-[13px] text-on-ink-muted transition-colors -outline-offset-2 hover:bg-white/10 hover:text-white aria-[current=page]:bg-white/10 aria-[current=page]:font-semibold aria-[current=page]:text-white max-md:min-h-11">{leaf.label}</Link>
        </li>
      ))}
    </ul>
  )
}

/** One menu of the wide rail. The label opens the page, the chevron only folds the submenu. */
function RailGroup({ item, open, active, onToggle }: { item: NavItem; open: boolean; active: boolean; onToggle: () => void }) {
  const { to, label, icon: Icon } = item
  return (
    <div>
      <div className={cn(ITEM, 'pr-1', active ? `${ACTIVE} before:inset-y-3 before:left-0 before:w-[3px]` : IDLE)}>
        <Link to={to} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl -outline-offset-2"><Icon aria-hidden className="size-5 shrink-0" />{label}</Link>
        <button type="button" aria-expanded={open} aria-label={`${label} submenu`} onClick={onToggle} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl -outline-offset-2 hover:bg-white/10">
          <ChevronDown aria-hidden className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </button>
      </div>
      {open && <SubLinks item={item} className="mt-1 mb-2 ml-5 border-l border-white/10 pl-2" />}
    </div>
  )
}

/** One menu of the narrow rail or the top bar. The submenu opens in a panel beside or under it. */
function Flyout({ item, active, top }: { item: NavItem; active: boolean; top: boolean }) {
  const { label, icon: Icon } = item
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  /** The panel sits in the top layer, which no container clips, so its place comes from the button. */
  const place = () => {
    const box = button.current!.getBoundingClientRect()
    const { style } = panel.current!
    style.left = `${top ? Math.min(box.left, innerWidth - 256) : box.right + 12}px`
    style.top = `${top ? box.bottom + 12 : box.top}px`
    style.maxHeight = `${innerHeight - (top ? box.bottom + 24 : 24)}px`
    style.translate = '0 0'
    requestAnimationFrame(() => {
      const over = panel.current ? panel.current.getBoundingClientRect().bottom - innerHeight + 12 : 0
      if (over > 0) style.translate = `0 ${-over}px`
    })
  }
  return (
    <>
      <button ref={button} type="button" popoverTarget={id} aria-expanded={open} title={label} onClick={place} className={cn(ITEM, 'cursor-pointer justify-center gap-2', active ? cn(ACTIVE, top ? 'before:inset-x-3 before:bottom-0 before:h-[3px]' : 'before:inset-y-3 before:left-0 before:w-[3px]') : IDLE, open && 'bg-white/10 text-white')}>
        <Icon aria-hidden className="size-5 shrink-0" />
        <span className={cn('sr-only', top && 'xl:not-sr-only xl:whitespace-nowrap')}>{label}</span>
        {top && <ChevronDown aria-hidden className={cn('hidden size-3.5 transition-transform 2xl:block', open && 'rotate-180')} />}
      </button>
      <div ref={panel} id={id} popover="auto" onToggle={(e) => setOpen(e.newState === 'open')} className="fixed m-0 w-60 overflow-y-auto rounded-card bg-ink p-2 text-on-ink shadow-float ring-1 ring-white/10">
        <p className="px-3 py-2 text-sm font-semibold">{label}</p>
        <SubLinks item={item} onPick={() => panel.current?.hidePopover()} />
      </div>
    </>
  )
}

/** The desktop menu: a column in the rail, or a row in the top bar. */
export function MainNav({ top = false }: { top?: boolean }) {
  const menu = useMenu()
  const { pathname, search } = useLocation()
  const nav = useRef<HTMLElement>(null)
  // A long submenu can push the open page below the edge of the rail.
  useEffect(() => {
    nav.current?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest' })
  }, [pathname, search])
  const here = menu.find((item) => isInside(item, pathname))?.to ?? null
  // Which submenu is unfolded. Opening another page unfolds its own again.
  const [folded, setFolded] = useState<{ on: string | null; open: string | null }>({ on: here, open: here })
  const open = folded.on === here ? folded.open : here
  return (
    <nav ref={nav} aria-label="Main menu" className={cn(top ? 'flex min-w-0 flex-1 justify-center gap-1' : 'no-scrollbar mt-6 min-h-0 flex-1 overflow-y-auto')}>
      {top ? menu.map((item) => <Flyout key={item.to} item={item} active={item.to === here} top />) : (
        <>
          <div className="space-y-1 max-xl:hidden">{menu.map((item) => <RailGroup key={item.to} item={item} active={item.to === here} open={item.to === open} onToggle={() => setFolded({ on: here, open: open === item.to ? null : item.to })} />)}</div>
          <div className="flex flex-col gap-1 xl:hidden">{menu.map((item) => <Flyout key={item.to} item={item} active={item.to === here} top={false} />)}</div>
        </>
      )}
    </nav>
  )
}

/** The whole menu for the phone sheet, one submenu open at a time. */
export function PhoneMenu() {
  const menu = useMenu()
  const { pathname } = useLocation()
  return (
    <div className="space-y-1 rounded-card bg-ink p-2 text-on-ink">
      {menu.map((item) => {
        const { to, label, icon: Icon } = item
        return (
          <details key={to} name="phone-menu" open={isInside(item, pathname)} className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-3 text-sm font-semibold -outline-offset-2 hover:bg-white/10 [&::-webkit-details-marker]:hidden">
              <Icon aria-hidden className="size-5" /><span className="flex-1">{label}</span><ChevronRight aria-hidden className="size-4 transition-transform group-open:rotate-90" />
            </summary>
            <SubLinks item={item} className="mb-2 ml-5 border-l border-white/10 pl-2" />
          </details>
        )
      })}
    </div>
  )
}
