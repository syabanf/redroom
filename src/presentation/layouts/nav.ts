import { BookOpen, House, LayoutGrid, Settings, Sofa, Users, Wallet, type LucideIcon } from 'lucide-react'
import { LIST_KINDS, LISTS } from '@/domain/lists'
import { MASTER, MASTER_KINDS } from '@/domain/master'
import { GUIDE_GROUPS } from '../features/guide/groups'

interface NavLeaf {
  to: string
  label: string
  /** Starts a named block inside the submenu. */
  head?: string
  /** Shown only to who can open this page as well as the menu. */
  needs?: string
}

export interface NavItem extends NavLeaf {
  icon: LucideIcon
  /** First path parts that belong to this menu, besides its own. */
  areas?: readonly string[]
  children: readonly NavLeaf[]
}

export const NAV: readonly NavItem[] = [
  {
    to: '/', label: 'Home', icon: House, children: [
      { to: '/', label: 'All work' },
      { to: '/?discipline=interior', label: 'Interior design' },
      { to: '/?discipline=architecture', label: 'Architecture' },
      { to: '/?discipline=plumbing', label: 'Plumbing' },
      { to: '/?discipline=electrical', label: 'Electrical' },
    ],
  },
  {
    to: '/projects', label: 'Projects', icon: LayoutGrid, children: [
      { to: '/projects', label: 'All projects' },
      { to: '/projects?stage=design', label: 'In design' },
      { to: '/projects?stage=review', label: 'Waiting for client' },
      { to: '/projects?stage=revise', label: 'Needs revision' },
      { to: '/projects?stage=approved', label: 'Approved' },
      { to: '/projects/new', label: 'New project' },
    ],
  },
  {
    to: '/finance', label: 'Finance', icon: Wallet, areas: ['contracts', 'invoices'], children: [
      { to: '/finance', label: 'Income' },
      { to: '/finance?tab=contracts', label: 'Contracts' },
      { to: '/finance?tab=invoices', label: 'Invoices' },
      { to: '/finance?tab=invoices&status=overdue', label: 'Overdue invoices' },
    ],
  },
  {
    to: '/catalog', label: 'Catalog', icon: Sofa, children: [
      { to: '/catalog', label: 'Furniture' },
      { to: '/catalog?view=custom', label: 'Custom furniture' },
      { to: '/catalog?view=paints', label: 'Paint colors' },
      { to: '/catalog?view=materials', label: 'Materials' },
    ],
  },
  {
    to: '/master', label: 'Master data', icon: Users, areas: ['import'], children: [
      ...MASTER_KINDS.map((kind, i) => ({ to: i === 0 ? '/master' : `/master?kind=${kind}`, label: MASTER[kind].label, head: i === 0 ? 'People and companies' : undefined })),
      ...LIST_KINDS.map((kind, i) => ({ to: `/master?kind=${kind}`, label: LISTS[kind].label, head: i === 0 ? 'Lists' : undefined })),
      { to: '/import', label: 'Import CSV', head: 'Tools' },
    ],
  },
  {
    to: '/settings', label: 'Settings', icon: Settings, children: [
      { to: '/settings', label: 'Company and pricing' },
      { to: '/settings#menu', label: 'Menu position' },
      { to: '/settings#quality', label: '3D quality' },
      { to: '/settings#data', label: 'Browser data' },
    ],
  },
  { to: '/guide', label: 'Guide', icon: BookOpen, children: [{ to: '/guide', label: 'All topics' }, ...GUIDE_GROUPS.map(({ id, ...rest }) => ({ to: `/guide#${id}`, ...rest }))] },
]

const PROJECT_PAGES = [['', 'Overview'], ['/studio', 'Studio'], ['/budget', 'Estimate'], ['/drawings', 'Working drawings'], ['/bim', 'BIM model'], ['/render', '3D render'], ['/versions', 'Versions']] as const

/** The submenu, with the pages of the project on screen when there is one. */
export function childrenOf(item: NavItem, pathname: string): readonly NavLeaf[] {
  const id = item.to === '/projects' && /^\/projects\/([^/]+)/.exec(pathname)?.[1]
  if (!id) return item.children
  return [...item.children, ...PROJECT_PAGES.map(([page, label], i) => ({ to: `/projects/${id}${page}`, label, head: i === 0 ? 'This project' : undefined }))]
}

export function isInside({ to, areas = [] }: NavItem, pathname: string): boolean {
  const area = pathname.split('/')[1]!
  return area === to.slice(1) || areas.includes(area)
}

interface Place {
  pathname: string
  search: string
  hash: string
}

/** The submenu link that describes the open page best: same path, and the most filters in common. */
export function currentLeaf(leaves: readonly NavLeaf[], { pathname, search, hash }: Place): NavLeaf | null {
  const here = new URLSearchParams(search)
  let best: NavLeaf | null = null
  let most = -1
  for (const leaf of leaves) {
    const url = new URL(leaf.to, 'http://x')
    const filters = [...url.searchParams]
    const fits = url.pathname === pathname && (!url.hash || url.hash === hash) && filters.every(([key, value]) => here.get(key) === value)
    const score = filters.length + (url.hash ? 1 : 0)
    if (fits && score > most) [best, most] = [leaf, score]
  }
  return best
}
