import { Suspense, useEffect, useState } from 'react'
import { Ellipsis, LogOut, PanelLeft, PanelTop, Plus, Search, UsersRound, type LucideIcon } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { cn } from '@/lib/cn'
import { ROLE_LABEL } from '@/domain/access'
import { useAccount } from '../hooks/useAccount'
import { useNavPosition } from '../hooks/useNavPosition'
import { useResource } from '../hooks/useResource'
import { useServices } from '../hooks/useServices'
import { BrandMark, Wordmark } from '../ui/BrandMark'
import { Button } from '../ui/Button'
import { buttonStyles } from '../ui/buttonStyles'
import { Dialog } from '../ui/Dialog'
import { Input } from '../ui/Field'
import { Entrance } from '../ui/Motion'
import { CardSkeleton } from '../ui/States'
import { ThemeToggle } from '../ui/ThemeToggle'
import { HelpButton } from '../features/guide/HelpButton'
import { MainNav, PhoneMenu } from './MainNav'
import { isInside } from './nav'
import { useMenu } from './useMenu'

function SearchDialog({ onClose }: { onClose: () => void }) {
  const { projects } = useServices()
  const { data } = useResource('search', projects.list)
  const navigate = useNavigate()
  const menu = useMenu()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const hits = [
    ...(data ?? []).map((p) => ({ to: `/projects/${p.id}`, label: p.name, hint: `${p.code}, ${p.client}` })),
    ...menu.flatMap((n) => n.children.map((c) => ({ to: c.to, label: c.label, hint: n.label }))),
  ].filter((h) => `${h.label} ${h.hint}`.toLowerCase().includes(q))
  const open = (to: string) => {
    onClose()
    void navigate(to)
  }
  return (
    <Dialog title="Search" onClose={onClose}>
      <Input
        aria-label="Search projects, clients or pages"
        placeholder="Name of a project, client or page"
        icon={<Search aria-hidden className="size-4" />}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && hits[0] && open(hits[0].to)}
      />
      <ul className="mt-3 max-h-80 overflow-y-auto">
        {hits.map((h) => (
          <li key={h.to}>
            <button type="button" onClick={() => open(h.to)} className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-raised">
              <span className="text-sm font-medium">{h.label}</span>
              <span className="text-xs text-muted">{h.hint}</span>
            </button>
          </li>
        ))}
        {hits.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nothing matches “{query}”.</li>}
      </ul>
    </Dialog>
  )
}

/** Tabs on the phone bar. The rest of the menu opens from More. */
const PHONE_TABS = 3
const PHONE_ITEM = 'flex min-w-16 flex-col items-center gap-1 text-[11px] font-semibold text-on-ink-muted aria-[current=page]:text-white'

const PhoneTab = ({ label, icon: Icon, active }: { label: string; icon: LucideIcon; active: boolean }) => (
  <>
    <span className={cn('grid h-9 w-12 place-items-center rounded-full', active && 'bg-accent')}>
      <Icon aria-hidden className="size-5" />
    </span>
    {label}
  </>
)

function AccountActions() {
  const { auth } = useServices()
  return (
    <div className="flex flex-wrap gap-2">
      <Link to="/login" className={buttonStyles({ variant: 'ink' })}><UsersRound aria-hidden className="size-4" />Switch account</Link>
      <Button onClick={auth.signOut}><LogOut aria-hidden className="size-4" />Log out</Button>
    </div>
  )
}

export function AppShell() {
  const account = useAccount()
  const menu = useMenu()
  const { pathname, key } = useLocation()
  const { settings } = useServices()
  const { data: company, reload } = useResource('shell-company', settings.get)
  useEffect(() => settings.onChange(() => void reload()), [settings, reload])
  const [searching, setSearching] = useState(false)
  // The visit on which the phone menu was opened. Going to any page closes it.
  const [menuOn, setMenuOn] = useState<string | null>(null)
  const [showingAccount, setShowingAccount] = useState(false)
  const [position, setPosition] = useNavPosition()
  const inMore = menu.slice(PHONE_TABS).some((n) => isInside(n, pathname))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearching(true)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const [today] = useState(() => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))
  const top = position === 'top'
  const brand = (
    <Link to="/" className="flex shrink-0 items-center gap-3 rounded-xl">
      <BrandMark className="size-11" />
      <span className="hidden xl:block">
        <Wordmark />
        {!top && <span className="mt-1 block text-[11px] text-on-ink-muted">From design to cost</span>}
      </span>
    </Link>
  )
  const controls = (
    <>
      <button type="button" onClick={() => setSearching(true)} aria-label="Search" className={cn('flex size-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-card text-sm text-muted shadow-card hover:bg-raised', !top && 'lg:w-64 lg:justify-start lg:px-4')}>
        <Search aria-hidden className="size-4" />
        {!top && <span className="hidden flex-1 text-left lg:block">Search project or client</span>}
        {!top && <kbd className="hidden text-xs lg:block">⌘K</kbd>}
      </button>
      <span className="hidden md:block">
        <Button variant="card" size="icon-lg" aria-label={top ? 'Move the menu to the side' : 'Move the menu to the top'} title={top ? 'Move the menu to the side' : 'Move the menu to the top'} onClick={() => setPosition(top ? 'side' : 'top')}>
          {top ? <PanelLeft aria-hidden className="size-5" /> : <PanelTop aria-hidden className="size-5" />}
        </Button>
      </span>
      <HelpButton className="max-sm:hidden" />
      <ThemeToggle />
      <Link to="/projects/new" className={buttonStyles({ variant: 'accent', className: 'max-sm:w-11 max-sm:px-0' })}>
        <Plus aria-hidden className="size-4" />
        <span className="max-sm:sr-only">New project</span>
      </Link>
      <button type="button" onClick={() => setShowingAccount(true)} aria-haspopup="dialog" title={`${account.name}, ${ROLE_LABEL[account.role]}`} className={cn('hidden h-11 cursor-pointer items-center gap-2 rounded-full bg-card p-1.5 text-fg shadow-card hover:bg-raised md:flex', !top && 'xl:pr-4')}>
        <span className="grid size-8 place-items-center rounded-full bg-accent text-sm font-semibold text-white">{account.name.charAt(0)}</span>
        <span className={cn('sr-only text-sm font-medium', !top && 'xl:not-sr-only')}>{account.name}</span>
      </button>
    </>
  )

  return (
    <div className={cn('flex h-dvh gap-4 bg-canvas canvas-glow p-3 lg:p-4', top && 'flex-col')}>
      {top ? (
        <div className="hidden shrink-0 items-center gap-2 rounded-hero bg-ink px-4 py-3 text-on-ink shadow-float md:flex">
          {brand}
          <MainNav top />
          {controls}
        </div>
      ) : (
        <aside className="hidden w-[76px] shrink-0 flex-col rounded-hero bg-ink p-4 text-on-ink shadow-float md:flex xl:w-60">
          {brand}
          <MainNav />
          <p className="mt-3 hidden rounded-2xl bg-white/5 p-3 xl:block">
            <span className="block truncate text-sm font-semibold">{company?.name ?? 'Studio'}</span>
            <span className="block text-xs text-on-ink-muted">Data stays in this browser</span>
          </p>
        </aside>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
        <header className={cn('flex h-11 shrink-0 items-center gap-2', top && 'md:hidden')}>
          <Link to="/" aria-label="Home" className="text-white md:hidden">
            <BrandMark className="size-11 shadow-card" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold sm:text-lg sm:leading-tight">{company?.name ?? ' '}</p>
            <p className="truncate text-xs text-muted">{today}</p>
          </div>
          {controls}
        </header>
        <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-px pb-24 md:pb-4">
          <Suspense fallback={<CardSkeleton lines={5} />}>
            <Entrance key={pathname}>
              <Outlet />
            </Entrance>
          </Suspense>
        </main>
      </div>

      <nav aria-label="Main menu" className="fixed inset-x-3 bottom-3 z-30 flex h-[68px] items-center justify-around rounded-[22px] bg-ink px-2 shadow-float md:hidden">
        {menu.slice(0, PHONE_TABS).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={PHONE_ITEM}>
            {({ isActive }) => <PhoneTab label={label} icon={Icon} active={isActive} />}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMenuOn(key)} aria-haspopup="dialog" className={cn(PHONE_ITEM, 'cursor-pointer', inMore && 'text-white')}>
          <PhoneTab label="More" icon={Ellipsis} active={inMore} />
        </button>
      </nav>
      {menuOn === key && (
        <Dialog title="Menu" onClose={() => setMenuOn(null)}>
          <PhoneMenu />
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">How to use this page<HelpButton /></div>
          <p className="mt-5 mb-2 text-sm"><strong>{account.name}</strong><span className="text-muted">, {ROLE_LABEL[account.role]}</span></p>
          <AccountActions />
        </Dialog>
      )}
      {showingAccount && <Dialog title={account.name} description={`${ROLE_LABEL[account.role]}. ${account.detail}`} onClose={() => setShowingAccount(false)}><AccountActions /></Dialog>}
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </div>
  )
}
