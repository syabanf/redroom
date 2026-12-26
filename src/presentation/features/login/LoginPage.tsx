import { useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { startPage, type Account, type Role } from '@/domain/access'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { BrandMark, Wordmark } from '../../ui/BrandMark'
import { Input } from '../../ui/Field'
import { CardSkeleton, ErrorState } from '../../ui/States'
import { ThemeToggle } from '../../ui/ThemeToggle'

const GROUPS: [Role, string, string][] = [
  ['owner', 'Owner', 'Every menu, including finance and margin'],
  ['designer', 'Designers', 'Projects, studio, drawings and catalog, without margin'],
  ['client', 'Clients', 'Their own portal: designs, invoices, progress'],
]
/** From this many names on, a search field helps. */
const SEARCH_FROM = 8

/** Quick login: one click on a name. */
export function LoginPage() {
  const { auth, settings } = useServices()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const { data, error, reload } = useResource('login', async () => {
    const [accounts, current, company] = await Promise.all([auth.accounts(), auth.current(), settings.get()])
    return { accounts, current, company }
  })
  const enter = (account: Account) => {
    auth.signIn(account)
    void navigate(startPage(account, params.get('next')), { replace: true })
  }
  const shown = data?.accounts.filter((a) => `${a.name} ${a.detail}`.toLowerCase().includes(query.trim().toLowerCase())) ?? []

  return (
    <div lang="en" className="grid min-h-dvh gap-4 bg-canvas canvas-glow p-3 lg:h-dvh lg:grid-cols-[1.1fr_1fr] lg:p-4">
      <section className="relative isolate flex min-h-64 flex-col justify-between overflow-hidden rounded-hero bg-ink p-6 text-white shadow-float lg:p-10">
        <img src="/landing/living.webp" alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-60" />
        <span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-black/80 via-black/10 to-black/50" />
        <Link to="/welcome" className="flex items-center gap-3 self-start rounded-xl"><BrandMark className="size-11" /><Wordmark className="h-6" /></Link>
        <p className="font-display text-4xl leading-tight font-light lg:text-6xl">From floor plan<span className="block font-semibold">to final price<span className="text-accent">.</span></span></p>
      </section>
      <main className="flex min-h-0 flex-col justify-center lg:overflow-y-auto">
        <div className="mx-auto my-auto w-full max-w-md rounded-card bg-card p-6 shadow-card sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-display text-3xl font-bold">Log in<span className="text-accent">.</span></h1>
            <ThemeToggle variant="soft" />
          </div>
          <p className="mt-1 mb-5 text-sm text-muted">Click your name{data && ` at ${data.company.name}`}. No password needed.</p>
          {error && <ErrorState error={error} onRetry={reload} />}
          {!data && !error && <CardSkeleton className="p-0 shadow-none" lines={6} />}
          {data && data.accounts.length >= SEARCH_FROM && <Input className="mb-4" aria-label="Search names" placeholder="Search names" icon={<Search aria-hidden className="size-4" />} value={query} onChange={(e) => setQuery(e.target.value)} />}
          {data && shown.length === 0 && <p className="py-6 text-center text-sm text-muted">No name matches “{query}”.</p>}
          {GROUPS.map(([role, title, hint]) => {
            const people = shown.filter((a) => a.role === role)
            return people.length > 0 && (
              <section key={role} aria-label={title} className="mb-4">
                <h2 className="text-sm font-semibold">{title}</h2>
                <p className="text-xs text-muted">{hint}</p>
                <ul className="mt-2 space-y-1.5">
                  {people.map((account) => (
                    <li key={account.id}>
                      <button type="button" onClick={() => enter(account)} className="group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl bg-raised px-3 py-2 text-left hover:bg-control">
                        <span aria-hidden className={role === 'owner' ? 'grid size-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-white' : 'grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-text'}>{account.name.charAt(0)}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{account.name}</span><span className="block truncate text-xs text-muted">{account.id === data?.current?.id ? 'Signed in now' : account.role === 'owner' ? '' : account.detail}</span></span>
                        <ArrowRight aria-hidden className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
          <p className="rounded-2xl bg-warning-soft p-3 text-xs text-warning">This login sets what each role sees in this browser. It does not lock the data, so do not use it with real clients yet.</p>
        </div>
      </main>
    </div>
  )
}
