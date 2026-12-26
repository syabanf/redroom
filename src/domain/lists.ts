import type { Finance } from './finance'
import { sameName, workOf, type MasterData, type MasterKind, type MasterRecord } from './master'
import type { Project } from './project'

/** Short lists that forms choose from. A record stores the chosen name, so a name is unique within its list. */
export type ListKind = 'propertyTypes' | 'styles' | 'clientTypes' | 'roles' | 'skills' | 'trades' | 'paymentMethods'

export const LISTS: Record<ListKind, { label: string; one: string; hint: string; first: readonly string[] }> = {
  propertyTypes: { label: 'Property types', one: 'property type', hint: 'Choices in the project brief.', first: ['Apartment', 'House', 'Office', 'Retail', 'Restaurant', 'Hotel'] },
  styles: { label: 'Design styles', one: 'design style', hint: 'Choices in the project brief. Create from a style keeps its own six looks.', first: ['Japandi', 'Modern minimalist', 'Industrial', 'Modern classic', 'Tropical', 'Scandinavian'] },
  clientTypes: { label: 'Client types', one: 'client type', hint: 'Suggestions on the client form.', first: ['Individual', 'Company'] },
  roles: { label: 'Job roles', one: 'job role', hint: 'Suggestions on the employee form.', first: ['Interior designer', 'Architect', 'Project manager', 'Quantity surveyor', 'Drafter', 'Craftsman'] },
  skills: { label: 'Skills', one: 'skill', hint: 'Choices on the employee form.', first: ['Space planning', 'Working drawings', '3D rendering', 'Custom furniture', 'Structure', 'Clean water pipes', 'Waste pipes', 'Electrical installation', 'Electrical panel', 'HVAC', 'Sprinkler', 'Cost estimating', 'Site supervision'] },
  trades: { label: 'Supplier trades', one: 'supplier trade', hint: 'Suggestions on the supplier form.', first: ['Furniture', 'Floor material', 'Paint', 'Lamp', 'Sanitary ware', 'Workshop'] },
  paymentMethods: { label: 'Payment methods', one: 'payment method', hint: 'Choices when you record a payment.', first: ['Bank transfer', 'Cash', 'Cheque or giro', 'Card'] },
}
export const LIST_KINDS = Object.keys(LISTS) as ListKind[]

/** The list behind the type, role or trade field of a master record. */
export const DETAIL_LIST: Record<MasterKind, ListKind> = { clients: 'clientTypes', employees: 'roles', suppliers: 'trades' }

/** Everything that stores a name from a list. */
export interface ListSources {
  master: MasterData
  projects: Project[]
  finance: Finance
}

export interface ListUse {
  id: string
  name: string
  area: 'projects' | 'invoices' | MasterKind
}

export interface ListEntry {
  name: string
  used: ListUse[]
}

function pairs(kind: ListKind, { master, projects, finance }: ListSources): [string, ListUse][] {
  const records = (area: MasterKind, names: (r: MasterRecord) => string[]) => master[area].flatMap((r) => names(r).map((n): [string, ListUse] => [n, { id: r.id, name: r.name, area }]))
  switch (kind) {
    case 'propertyTypes':
    case 'styles':
      return projects.map((p) => [kind === 'styles' ? p.style : p.type, { id: p.id, name: p.name, area: 'projects' }])
    case 'paymentMethods':
      return finance.invoices.flatMap((i) => i.payments.map((p): [string, ListUse] => [p.method, { id: i.id, name: i.number, area: 'invoices' }]))
    case 'skills':
      return records('employees', (r) => workOf(r).skills)
    case 'clientTypes':
      return records('clients', (r) => [r.detail])
    case 'roles':
      return records('employees', (r) => [r.detail])
    case 'trades':
      return records('suppliers', (r) => [r.detail])
  }
}

/** The list with its uses. A name that a record already carries belongs to the list too. */
export function entriesOf(kind: ListKind, sources: ListSources): ListEntry[] {
  const entries: ListEntry[] = []
  const entry = (name: string) => {
    let found = entries.find((e) => sameName(e.name, name))
    if (!found) entries.push((found = { name: name.trim(), used: [] }))
    return found
  }
  for (const name of sources.master.lists?.[kind] ?? LISTS[kind].first) entry(name)
  for (const [name, use] of pairs(kind, sources)) {
    if (!name.trim()) continue
    const { used } = entry(name)
    if (!used.some((u) => u.id === use.id)) used.push(use)
  }
  return entries
}

const store = (kind: ListKind, sources: ListSources, names: string[]): ListSources => ({ ...sources, master: { ...sources.master, lists: { ...sources.master.lists, [kind]: names } } })

/** Adds a name, or renames `from` in the list and in every record that carries it. */
export function saveEntry(kind: ListKind, from: string | null, to: string, sources: ListSources): ListSources {
  const name = to.trim()
  if (!name) throw new Error(`Enter the ${LISTS[kind].one}.`)
  const names = entriesOf(kind, sources).map((e) => e.name)
  if (names.some((n) => sameName(n, name) && !(from && sameName(n, from)))) throw new Error(`${name} is already in the list.`)
  if (from === null) return store(kind, sources, [...names, name])

  const swap = (value: string) => (sameName(value, from) ? name : value)
  const next = store(kind, sources, names.map(swap))
  const { master, projects, finance } = next
  const records = (area: MasterKind, change: (r: MasterRecord) => MasterRecord) => ({ ...next, master: { ...master, [area]: master[area].map(change) } })
  switch (kind) {
    case 'propertyTypes':
      return { ...next, projects: projects.map((p) => ({ ...p, type: swap(p.type) })) }
    case 'styles':
      return { ...next, projects: projects.map((p) => ({ ...p, style: swap(p.style) })) }
    case 'paymentMethods':
      return { ...next, finance: { ...finance, invoices: finance.invoices.map((i) => ({ ...i, payments: i.payments.map((p) => ({ ...p, method: swap(p.method) })) })) } }
    case 'skills':
      return records('employees', (r) => (r.work ? { ...r, work: { ...r.work, skills: r.work.skills.map(swap) } } : r))
    case 'clientTypes':
      return records('clients', (r) => ({ ...r, detail: swap(r.detail) }))
    case 'roles':
      return records('employees', (r) => ({ ...r, detail: swap(r.detail) }))
    case 'trades':
      return records('suppliers', (r) => ({ ...r, detail: swap(r.detail) }))
  }
}

export function removeEntry(kind: ListKind, name: string, sources: ListSources): ListSources {
  const entries = entriesOf(kind, sources)
  const used = entries.find((e) => sameName(e.name, name))?.used ?? []
  if (used.length) throw new Error(`${name} is still used in ${namesOf(used)}.`)
  if (entries.length === 1) throw new Error('A form needs at least one choice. Add another one first.')
  return store(kind, sources, entries.map((e) => e.name).filter((n) => !sameName(n, name)))
}

/** "A, B, C and 2 more" */
export const namesOf = (items: readonly { name: string }[]) => `${items.slice(0, 3).map((u) => u.name).join(', ')}${items.length > 3 ? ` and ${items.length - 3} more` : ''}`
