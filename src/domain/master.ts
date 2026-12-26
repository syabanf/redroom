import { parseAmount } from '@/lib/format'
import { CATEGORY_LABEL, type Asset, type AssetCategory, type Catalog, type Material } from './catalog'
import type { ListKind } from './lists'
import { DISCIPLINE, type Discipline, type Project } from './project'

export type MasterKind = 'clients' | 'employees' | 'suppliers'

export const EMPLOYMENTS = ['Permanent', 'Contract', 'Freelance'] as const

/** What an employee can do and on which terms. */
export interface WorkProfile {
  skills: string[]
  /** Types of project this person takes. */
  disciplines: Discipline[]
  employment: string
  /** Rupiah a day. Zero when unknown. */
  dayRate: number
  /** Calendar day, or empty. */
  joined: string
  /** Licences such as SKA, SKK or STRA, with their expiry. */
  certificates: string
  onLeave: boolean
}

/** A person or company. Projects and catalog items refer to it by name, so a name is unique within its kind. */
export interface MasterRecord {
  id: string
  name: string
  /** Client type, employee position or supplier trade. */
  detail: string
  phone: string
  email: string
  address: string
  /** Employees only. Read it through `workOf`. */
  work?: WorkProfile
}

const NO_WORK: WorkProfile = { skills: [], disciplines: [], employment: '', dayRate: 0, joined: '', certificates: '', onLeave: false }
export const workOf = (record: MasterRecord): WorkProfile => record.work ?? NO_WORK

/** Puts people who take this type of work first and those on leave last. */
export const byFit = <T extends { record: MasterRecord }>(rows: readonly T[], discipline: Discipline): T[] => {
  const rank = ({ record }: T) => (workOf(record).onLeave ? 2 : workOf(record).disciplines.includes(discipline) ? 0 : 1)
  return rows.toSorted((a, b) => rank(a) - rank(b))
}

/** `lists` holds the choices the studio changed. A list that is absent still has its first choices. */
export type MasterData = Record<MasterKind, MasterRecord[]> & { lists?: Partial<Record<ListKind, string[]>> }

export const MASTER: Record<MasterKind, { label: string; one: string; detail: string }> = {
  clients: { label: 'Clients', one: 'client', detail: 'Type' },
  employees: { label: 'Employees', one: 'employee', detail: 'Role' },
  suppliers: { label: 'Suppliers', one: 'supplier', detail: 'Trade' },
}
export const MASTER_KINDS = Object.keys(MASTER) as MasterKind[]

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function masterProblem(kind: MasterKind, record: MasterRecord, all: readonly MasterRecord[]): string | null {
  if (!record.name.trim()) return `Enter the ${MASTER[kind].one} name.`
  if (record.email.trim() && !/^\S+@\S+\.\S+$/.test(record.email.trim())) return `The email of ${record.name} is not valid.`
  if (all.some((r) => r.id !== record.id && sameName(r.name, record.name))) return `${record.name.trim()} is already in the ${MASTER[kind].one} list.`
  return null
}

const blank = { detail: '', phone: '', email: '', address: '' }

/** The first master lists of a studio that has worked without them. */
export function collectMaster(projects: readonly Project[], catalog: Catalog, designer: string, newId: () => string): MasterData {
  const list = (names: string[], detail = '') => [...new Set(names.map((n) => n.trim()).filter(Boolean))].map((name): MasterRecord => ({ ...blank, id: newId(), name, detail }))
  return {
    clients: list(projects.map((p) => p.client)),
    employees: list([designer], 'Interior designer'),
    suppliers: list([...catalog.assets, ...catalog.materials].map((i) => i.supplier)),
  }
}

export interface Use {
  id: string
  name: string
  /** The part of the catalog that lists it. Absent on projects. */
  view?: 'assets' | 'materials' | 'paints'
}

/** Projects and catalog items that name this record. */
export function usedBy(kind: MasterKind, name: string, projects: readonly Project[], catalog: Catalog): Use[] {
  if (kind === 'suppliers') {
    const items: (Use & { supplier: string })[] = [...catalog.assets.map((a) => ({ ...a, view: 'assets' as const })), ...catalog.materials.map((m) => ({ ...m, view: isPaint(m) ? ('paints' as const) : ('materials' as const) }))]
    return items.filter((i) => sameName(i.supplier, name))
  }
  return projects.filter((p) => (kind === 'clients' ? sameName(p.client, name) : p.team?.some((n) => sameName(n, name))))
}

export const isPaint = (m: Material) => m.kind === 'wall' && m.texture === 'plain'

export type ImportKind = MasterKind | 'paints' | 'assets'

export const IMPORT_LABEL: Record<ImportKind, string> = { clients: 'Clients', employees: 'Employees', suppliers: 'Suppliers', paints: 'Paint colors', assets: 'Furniture' }

/** Column headers of each CSV, the required name first. */
export const IMPORT_COLUMNS: Record<ImportKind, readonly string[]> = {
  clients: ['Name', 'Type', 'Phone', 'Email', 'Address'],
  employees: ['Name', 'Role', 'Phone', 'Email', 'Address', 'Skills', 'Project type', 'Employment', 'Day rate', 'Start date', 'Certificates'],
  suppliers: ['Name', 'Trade', 'Phone', 'Email', 'Address'],
  paints: ['Name', 'Color code', 'Hex', 'Price per m2', 'Labor per m2', 'Supplier'],
  assets: ['Name', 'SKU', 'Category', 'Width mm', 'Depth mm', 'Height mm', 'Purchase price', 'Installation cost', 'Supplier', 'Lead time days'],
}

export type ImportRow = { line: number; cells: Record<string, string>; problem: string | null }

const normal = (header: string) => header.toLowerCase().replace('²', '2').replace(/[^a-z0-9]/g, '')
const categoryOf = (text: string) => (Object.keys(CATEGORY_LABEL) as AssetCategory[]).find((c) => sameName(CATEGORY_LABEL[c], text) || c === text.trim().toLowerCase())

/** Several values in one cell, split by semicolons. */
const listOf = (text: string) => [...new Set(text.split(';').map((s) => s.trim()).filter(Boolean))]
const disciplineNamed = (text: string) => (Object.keys(DISCIPLINE) as Discipline[]).find((d) => sameName(DISCIPLINE[d], text) || d === text.trim().toLowerCase())

/** One record as a CSV row, in the order of `IMPORT_COLUMNS`. */
export function masterCells(kind: MasterKind, record: MasterRecord): string[] {
  const { name, detail, phone, email, address } = record
  const work = workOf(record)
  return [name, detail, phone, email, address, ...(kind === 'employees' ? [work.skills.join('; '), work.disciplines.map((d) => DISCIPLINE[d]).join('; '), work.employment, String(work.dayRate || ''), work.joined, work.certificates] : [])]
}

function employeeProblem(cells: Record<string, string>): string | null {
  const unknown = listOf(cells['Project type']!).find((d) => !disciplineNamed(d))
  if (unknown) return `Unknown project type "${unknown}"`
  if (cells['Employment'] && !EMPLOYMENTS.some((e) => sameName(e, cells['Employment']!))) return `Employment must be ${EMPLOYMENTS.join(', ')}`
  if (!(parseAmount(cells['Day rate']!) >= 0)) return 'Day rate is not a number'
  if (cells['Start date'] && !(/^\d{4}-\d{2}-\d{2}$/.test(cells['Start date']) && Date.parse(cells['Start date']))) return 'Start date must be year-month-day, for example 2024-03-01'
  return null
}

function rowProblem(kind: ImportKind, cells: Record<string, string>): string | null {
  const bad = (columns: string[], ok: (n: number) => boolean) => columns.find((c) => !ok(parseAmount(cells[c]!)))
  if (!cells.Name) return 'Name is empty'
  if (kind === 'paints') {
    if (!/^#?[0-9a-f]{6}$/i.test(cells.Hex!)) return 'Hex must have 6 digits, for example #E8DFD0'
    const column = bad(['Price per m2', 'Labor per m2'], (n) => n >= 0)
    return column ? `${column} is not a number` : null
  }
  if (kind === 'assets') {
    if (!categoryOf(cells.Category!)) return `Unknown category "${cells.Category}"`
    const size = bad(['Width mm', 'Depth mm', 'Height mm'], (n) => n > 0)
    if (size) return `${size} must be above zero`
    const column = bad(['Purchase price', 'Installation cost', 'Lead time days'], (n) => n >= 0)
    return column ? `${column} is not a number` : null
  }
  if (cells.Email && !/^\S+@\S+\.\S+$/.test(cells.Email)) return 'Email is not valid'
  return kind === 'employees' ? employeeProblem(cells) : null
}

/** Matches CSV rows to the columns of `kind` by header, in any order, and names what is wrong with each row. */
export function readImport(kind: ImportKind, table: readonly string[][]): ImportRow[] {
  const [header = [], ...body] = table
  const places = IMPORT_COLUMNS[kind].map((column) => [column, header.findIndex((h) => normal(h) === normal(column))] as const)
  if (places[0]![1] < 0) throw new Error(`The first row has no "Name" column. Download the ${IMPORT_LABEL[kind].toLowerCase()} template to see the layout.`)
  const seen = new Set<string>()
  return body.map((row, i) => {
    const cells = Object.fromEntries(places.map(([column, at]) => [column, at < 0 ? '' : (row[at] ?? '').trim()]))
    const name = cells.Name!.toLowerCase()
    const problem = rowProblem(kind, cells) ?? (seen.has(name) ? 'Name appears twice in the file' : null)
    seen.add(name)
    return { line: i + 2, cells, problem }
  })
}

/** Adds new names and updates known ones. An empty cell keeps the stored value. */
function merge<T extends { name: string }>(stored: readonly T[], rows: readonly ImportRow[], read: (cells: Record<string, string>, old: T | undefined) => T): T[] {
  const next = [...stored]
  for (const { cells } of rows) {
    const at = next.findIndex((r) => sameName(r.name, cells.Name!))
    const record = read(cells, next[at])
    if (at < 0) next.push(record)
    else next[at] = record
  }
  return next
}

const amount = (text: string, old: number | undefined) => (text ? parseAmount(text) : (old ?? 0))

const mergeWork = (c: Record<string, string>, old: WorkProfile): WorkProfile => ({
  ...old,
  skills: c.Skills ? listOf(c.Skills) : old.skills,
  disciplines: c['Project type'] ? listOf(c['Project type']).map((d) => disciplineNamed(d)!) : old.disciplines,
  employment: EMPLOYMENTS.find((e) => sameName(e, c['Employment']!)) ?? old.employment,
  dayRate: amount(c['Day rate']!, old.dayRate),
  joined: c['Start date'] || old.joined,
  certificates: c.Certificates || old.certificates,
})

export const mergeMaster = (kind: MasterKind, stored: readonly MasterRecord[], rows: readonly ImportRow[], newId: () => string) =>
  merge(stored, rows, (c, old): MasterRecord => ({
    id: old?.id ?? newId(),
    name: old?.name ?? c.Name!,
    detail: c[MASTER[kind].detail] || old?.detail || '',
    phone: c.Phone || old?.phone || '',
    email: c.Email || old?.email || '',
    address: c.Address || old?.address || '',
    ...(kind === 'employees' && { work: mergeWork(c, old ? workOf(old) : NO_WORK) }),
  }))

export const blankPaint = (id: string): Material => ({ id, sku: '', name: '', kind: 'wall', texture: 'plain', color: '#e8dfd0', repeatMm: 1000, pricePerM2: 0, laborPerM2: 0, waste: 0.05, supplier: '', leadDays: 2, upcharge: 0 })

/** Matches names among the paints only. A floor or finish with the same name stays as it is. */
export const mergePaints = (stored: readonly Material[], rows: readonly ImportRow[], newId: () => string) => [
  ...stored.filter((m) => !isPaint(m)),
  ...merge(stored.filter(isPaint), rows, (c, old): Material => ({
    ...(old ?? blankPaint(newId())),
    name: old?.name ?? c.Name!,
    sku: c['Color code'] || old?.sku || '',
    color: `#${c.Hex!.replace('#', '').toLowerCase()}`,
    pricePerM2: amount(c['Price per m2']!, old?.pricePerM2),
    laborPerM2: amount(c['Labor per m2']!, old?.laborPerM2),
    supplier: c.Supplier || old?.supplier || '',
  })),
]

export const mergeAssets = (stored: readonly Asset[], rows: readonly ImportRow[], newId: () => string) =>
  merge(stored, rows, (c, old): Asset => ({
    ...(old ?? { id: newId(), shape: 'model' as const, elevation: 0, color: '#c9b79f', modelId: null }),
    name: old?.name ?? c.Name!,
    sku: c.SKU || old?.sku || '',
    category: categoryOf(c.Category!)!,
    w: parseAmount(c['Width mm']!),
    d: parseAmount(c['Depth mm']!),
    h: parseAmount(c['Height mm']!),
    price: amount(c['Purchase price']!, old?.price),
    installCost: amount(c['Installation cost']!, old?.installCost),
    supplier: c.Supplier || old?.supplier || '',
    leadDays: amount(c['Lead time days']!, old?.leadDays),
  }))
