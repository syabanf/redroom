import { beforeEach, describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { seedFinance } from '@/infrastructure/local/financeSeed'
import { seedMaster } from '@/infrastructure/local/masterSeed'
import { seedProjects, seedSettings } from '@/infrastructure/local/projectSeed'
import { floorBounds } from '@/domain/design'
import type { Project } from '@/domain/project'
import type { Ports } from './ports'
import { createServices, type Services } from './services'

function memory(): Ports {
  let [catalog, master, settings] = [seedCatalog(), structuredClone(seedMaster), seedSettings]
  const projects = new Map<string, Project>(seedProjects(catalog, '2026-01-10T03:00:00.000Z').map((p) => [p.id, p]))
  let finance = seedFinance([...projects.values()], '2026-01-10T03:00:00.000Z')
  let account: string | null = null
  const unused = () => Promise.reject(new Error('not used here'))
  return {
    clock: { now: () => '2026-01-11T03:00:00.000Z' },
    projects: { list: async () => [...projects.values()], get: async (id) => projects.get(id) ?? null, save: async (p) => void projects.set(p.id, p), remove: async (id) => void projects.delete(id) },
    catalog: { get: async () => catalog, save: async (next) => void (catalog = next) },
    master: { get: async () => master, save: async (next) => void (master = next) },
    finance: { get: async () => finance, save: async (next) => void (finance = next) },
    settings: { get: async () => settings, save: async (next) => void (settings = next) },
    session: { get: () => account, set: (id) => void (account = id), onChange: () => () => undefined },
    files: { put: unused, get: unused, remove: unused },
    plans: { read: unused, sample: unused, pixels: unused },
    reset: unused,
  }
}

let services: Services
beforeEach(() => {
  services = createServices(memory())
})
const find = async (kind: 'clients' | 'suppliers' | 'employees', name: string) => (await services.master.list())[kind].find((r) => r.record.name === name)

describe('lists', () => {
  it('renames a style in its projects and a payment method in the invoices', async () => {
    await services.lists.rename('styles', 'Japandi', 'Wabi-sabi')
    expect((await services.projects.get('prj-apartemen'))!.style).toBe('Wabi-sabi')
    await services.lists.rename('paymentMethods', 'Bank transfer', 'Wire')
    expect((await services.lists.all()).paymentMethods.find((e) => e.name === 'Wire')!.used.length).toBeGreaterThan(0)
  })

  it('keeps an added choice until it is deleted', async () => {
    await services.lists.add('trades', 'Glass')
    expect(await services.lists.names('trades')).toContain('Glass')
    await services.lists.remove('trades', 'Glass')
    expect(await services.lists.names('trades')).not.toContain('Glass')
  })
})

describe('master data', () => {
  it('takes projects along when a client is renamed and blocks deletion while in use', async () => {
    const { record, used } = (await find('clients', 'Rina Halim'))!
    expect(used.map((u) => u.id)).toEqual(['prj-apartemen'])
    await expect(services.master.remove('clients', record)).rejects.toThrow('still used')
    await services.master.save('clients', { ...record, name: 'Rina H. Putri' })
    expect((await services.projects.get('prj-apartemen')).client).toBe('Rina H. Putri')
  })

  it('takes catalog items along when a supplier is renamed and keeps custom furniture', async () => {
    const { record } = (await find('suppliers', 'Rumah Jati'))!
    await services.master.save('suppliers', { ...record, name: 'Jati Baru' })
    const catalog = await services.catalog.get()
    expect(catalog.assets.some((a) => a.supplier === 'Rumah Jati')).toBe(false)
    expect((await find('suppliers', 'Jati Baru'))!.used).toHaveLength(11)
    expect(catalog.cabinets).toHaveLength(7)
  })

  it('renames an employee in teams and in the company profile', async () => {
    await services.projects.updateTeam('prj-dapur', ['Ayu Prameswari'])
    await services.master.save('employees', { ...(await find('employees', 'Ayu Prameswari'))!.record, name: 'Ayu P.' })
    expect((await services.projects.get('prj-dapur')).team).toEqual(['Ayu P.'])
    expect((await services.settings.get()).designer).toBe('Ayu P.')
  })

  it('registers a client typed into a brief once', async () => {
    const { name, location, type, style, needs, targetBudget } = await services.projects.get('prj-dapur')
    for (const client of ['New Client', 'new client ']) await services.projects.updateBrief('prj-dapur', { name, location, type, style, needs, targetBudget, client })
    expect(await services.master.names('clients')).toHaveLength(5)
  })
})

describe('plans and catalog', () => {
  const plan = { imageId: 'f1', x: 0, y: 0, width: 100, height: 100, mmPerPx: 10, calibrated: true, opacity: 0.6, visible: true }
  it('puts a plan under one floor or on a new one, leaving walls alone', async () => {
    const [first] = (await services.projects.get('prj-dapur')).design.floors
    const changed = await services.projects.attachPlan('prj-dapur', plan, first!.id)
    const { center } = floorBounds(first!)
    const centred = { ...plan, x: center.x - 500, y: center.y - 500 }
    expect(changed.design.floors[0]).toEqual({ ...first, plan: centred })
    expect((await services.projects.attachPlan('prj-dapur', plan, null)).design.floors.at(-1)).toMatchObject({ plan: centred, walls: [] })
  })

  it('refuses to delete a paint that a room uses', async () => {
    await expect(services.catalog.removeMaterial('wal-white')).rejects.toThrow('Still used')
  })
})

describe('finance', () => {
  it('keeps a project that has contracts and deletes one without', async () => {
    await expect(services.projects.remove('prj-dapur')).rejects.toThrow('has contract KTR-')
    await services.projects.remove('prj-kafe')
    expect((await services.projects.list()).some((p) => p.id === 'prj-kafe')).toBe(false)
  })

  it('clears the claim of a client when the studio records the payment', async () => {
    const open = (await services.finance.load()).finance.invoices.find((i) => i.contractId === 'ktr-3')!
    await services.finance.claimPaid(open.id, 'Transfer pagi ini')
    await services.finance.pay(open.id, { date: '2026-01-11', amount: open.amount, method: 'Bank transfer', note: '' })
    expect((await services.finance.load()).finance.invoices.find((i) => i.id === open.id)).toMatchObject({ claim: null, payments: [{ amount: open.amount }] })
    await expect(services.finance.claimPaid(open.id, '')).rejects.toThrow('nothing left to pay')
  })
})

describe('accounts', () => {
  const account = async (name: string) => (await services.auth.accounts()).find((a) => a.name === name)!

  it('signs the owner, employees and clients in, and forgets a deleted record', async () => {
    expect(await services.auth.current()).toBeNull()
    const laras = await account('Laras Putri')
    services.auth.signIn(laras)
    expect(await services.auth.current()).toMatchObject({ name: 'Laras Putri', role: 'designer' })
    const { record, used } = (await find('employees', 'Laras Putri'))!
    for (const { id } of used) await services.projects.updateTeam(id, [])
    await services.master.remove('employees', record)
    expect(await services.auth.current()).toBeNull()
  })

  it('writes who changed the design, and keeps two people apart within one session', async () => {
    const project = await services.projects.get('prj-apartemen')
    const moved = (x: number) => ({ floors: project.design.floors.map((f) => ({ ...f, items: f.items.map((i, n) => (n === 0 ? { ...i, x } : i)) })) })
    services.auth.signIn(await account('Ayu Prameswari'))
    await services.projects.saveDesign(project.id, moved(1111))
    await services.projects.saveDesign(project.id, moved(2222))
    services.auth.signIn(await account('Dimas Nugroho'))
    await services.projects.saveDesign(project.id, moved(3333))
    const saved = await services.projects.saveRevision(project.id, moved(3333), 'uji')
    expect(saved.log!.slice(-2).map((e) => e.by)).toEqual(['Ayu Prameswari', 'Dimas Nugroho'])
    expect(saved.revisions.at(-1)!.by).toBe('Dimas Nugroho')
    expect(saved.revisions[0]!.by).toBeUndefined()
  })
})
