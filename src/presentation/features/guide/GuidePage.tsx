import { useState } from 'react'
import { ArrowRight, BookOpen, Search } from 'lucide-react'
import { Link } from 'react-router'
import { canOpen } from '@/domain/access'
import { useAccount } from '../../hooks/useAccount'
import { useHashScroll } from '../../hooks/useHashScroll'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { PageHeader } from '../../ui/PageHeader'
import { EmptyState } from '../../ui/States'
import { guideFor, searchGuide } from './content'
import { GUIDE_GROUPS } from './groups'
import { GuideBody } from './GuideBody'

/** The full guide: search, contents, then every section the account can use. */
export function GuidePage() {
  const account = useAccount()
  const [query, setQuery] = useState('')
  useHashScroll()
  const found = searchGuide(guideFor(account), query)
  const groups = GUIDE_GROUPS.map((g) => ({ ...g, sections: found.filter((s) => s.group === g.id) })).filter((g) => g.sections.length > 0)
  return (
    <>
      <PageHeader icon={<BookOpen className="size-6" />} kicker="How to use Redroom" title="Guide" actions={<Input tone="card" className="w-full sm:w-72" aria-label="Search the guide" placeholder="Search, for example invoice" icon={<Search aria-hidden className="size-4" />} value={query} onChange={(e) => setQuery(e.target.value)} />} />
      {groups.length === 0 ? <EmptyState title={`Nothing in the guide about “${query}”`} action={<Button size="sm" onClick={() => setQuery('')}>Clear search</Button>} /> : (
        <div className="grid items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <Card className="no-scrollbar top-0 max-h-[calc(100dvh-8rem)] overflow-y-auto max-lg:hidden lg:sticky">
            <nav aria-label="Contents" className="space-y-4">
              {groups.map((g) => (
                <div key={g.id}>
                  <p className="mb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{g.label}</p>
                  <ul>{g.sections.map((s) => <li key={s.id}><Link to={`#${s.id}`} className="-mx-2 block rounded-lg px-2 py-1.5 text-sm text-body hover:bg-raised hover:text-fg">{s.title}</Link></li>)}</ul>
                </div>
              ))}
            </nav>
          </Card>
          <div className="min-w-0 space-y-6">
            {groups.map((g) => (
              <section key={g.id} id={g.id} aria-label={g.label} className="scroll-mt-2 space-y-4">
                <p className="text-sm font-semibold text-accent-text">{g.label}</p>
                {g.sections.map((s) => (
                  <div key={s.id} id={s.id} className="scroll-mt-2"><Card>
                    <h2 className="font-display text-lg font-semibold">{s.title}</h2>
                    <p className="mt-1 mb-4 text-sm text-muted">{s.summary}</p>
                    <div className={s.image ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : undefined}>
                      <GuideBody section={s} />
                      {s.image && <img src={`/landing/${s.image}.webp`} alt="" width={1280} height={800} loading="lazy" className="h-auto w-full rounded-2xl border border-line max-xl:order-first" />}
                    </div>
                    {s.open && canOpen(account, s.open.to.split('?')[0]!) && <Link to={s.open.to} className={buttonStyles({ size: 'sm', className: 'mt-5' })}>{s.open.label}<ArrowRight aria-hidden className="size-3.5" /></Link>}
                  </Card></div>
                ))}
              </section>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
