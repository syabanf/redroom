import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { picture } from './content'

export const PANEL = 'rounded-lg bg-card shadow-card'
export const RED_BUTTON = 'inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-dark'
export const SOFT_BUTTON = 'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-control px-5 text-sm font-semibold text-fg transition-colors hover:bg-line-strong'
/** For controls that float over a picture, whatever the theme. */
const FLOATING = 'inline-flex min-h-12 min-w-12 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors'
export const GLASS_BUTTON = `${FLOATING} bg-white/90 text-[#16191d] hover:bg-white`
export const GLASS_RED_BUTTON = `${FLOATING} bg-accent text-white hover:bg-accent-dark`

export const Bracket = ({ children }: { children: ReactNode }) => (
  <span className="text-xs font-medium tracking-wider text-fg uppercase tabular"><span className="text-muted">[ </span>{children}<span className="text-muted"> ]</span></span>
)

/** One word whose letters rise out of a mask. The page's motion looks for `data-letter`. */
const Letters = ({ word, className }: { word: string; className?: string }) => (
  <span className={cn('inline-block overflow-hidden pb-[.08em] whitespace-nowrap', className)}>{[...word].map((letter, i) => <span key={i} data-letter className="inline-block whitespace-pre">{letter}</span>)}</span>
)

/** "INTERIOR STUDIO": the first word dark, the rest grey. */
export const BigTitle = ({ first, rest, text }: { first: string; rest: string; text?: string }) => (
  <header data-title className="mb-10 lg:mb-16 lg:ml-[33%]">
    <h2 className="text-[clamp(2.5rem,7.6vw,7rem)] leading-[.95] font-light tracking-tighter uppercase">
      <span className="sr-only">{first} {rest}</span>
      <span aria-hidden className="flex flex-wrap gap-x-[.25em]"><Letters word={first} /><Letters word={rest} className="text-fg/45" /></span>
    </h2>
    {text && <p data-reveal className="mt-5 max-w-sm text-sm text-body">{text}</p>}
  </header>
)

/** A picture that drifts inside its frame while the page scrolls and comes closer under the pointer. */
export const Photo = ({ name, alt = '', className }: { name: string; alt?: string; className?: string }) => (
  <div className={cn('group overflow-hidden rounded-lg', className)}>
    <div data-drift className="size-full scale-[1.16]">
      <img src={picture(name)} alt={alt} loading="lazy" className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-110" />
    </div>
  </div>
)
