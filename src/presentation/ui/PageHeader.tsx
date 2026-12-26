import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

interface PageHeaderProps {
  kicker?: ReactNode
  title: string
  icon?: ReactNode
  crumbs?: readonly { label: string; to: string }[]
  actions?: ReactNode
}

export function PageHeader({ kicker, title, icon, crumbs, actions }: PageHeaderProps) {
  return (
    <header className="mb-6">
      {crumbs && (
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-muted">
          {crumbs.map((c) => (
            <span key={c.to} className="flex items-center gap-1">
              <Link to={c.to} className="hover:text-fg">{c.label}</Link>
              <ChevronRight aria-hidden className="size-3 text-subtle" />
            </span>
          ))}
          <span className="font-medium text-fg">{title}</span>
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {icon && <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-blush text-blush-text">{icon}</span>}
          <div className="min-w-0">
            {kicker && <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">{kicker}</p>}
            <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  )
}
