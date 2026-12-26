import { sameName, type MasterData } from './master'
import type { Project, Revision } from './project'

/** Who uses the app. The owner sees money, the design team sees client prices, a client sees the portal. */
export type Role = 'owner' | 'designer' | 'client'
export const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', designer: 'Design team', client: 'Client' }

export interface Account {
  id: string
  name: string
  role: Role
  detail: string
}

export const OWNER: Account = { id: 'owner', name: 'Studio owner', role: 'owner', detail: 'Every menu, including finance and margin' }

/** Everyone who can sign in: the owner, then employees and clients from the master data. */
export const accountsOf = (master: MasterData): Account[] => [
  OWNER,
  ...master.employees.map(({ id, name, detail }): Account => ({ id, name, role: 'designer', detail })),
  ...master.clients.map(({ id, name, detail }): Account => ({ id, name, role: 'client', detail })),
]

const DESIGNER_AREAS = ['projects', 'catalog', 'review', 'guide']

/** Whether an account may open a path. A list of what is allowed, so a new page starts closed. */
export function canOpen({ id, role }: Account, path: string): boolean {
  const [area, target] = path.split('/').filter(Boolean)
  if (role === 'owner') return true
  if (role === 'designer') return !area || DESIGNER_AREAS.includes(area)
  return area === 'review' || (area === 'portal' && target === id)
}

/** Clients open only what the studio sent them. */
export const canReview = (account: Account, project: Project, revision: Revision) =>
  account.role !== 'client' || (revision.status !== 'saved' && sameName(project.client, account.name))

/** Where to go after signing in: the page that was asked for when it is allowed, else the account's own start page. */
export function startPage(account: Account, asked: string | null): string {
  if (asked && /^\/(?!\/)/.test(asked) && canOpen(account, asked.split(/[?#]/)[0]!)) return asked
  return account.role === 'client' ? `/portal/${account.id}` : '/'
}
