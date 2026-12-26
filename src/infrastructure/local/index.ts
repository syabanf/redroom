import { clear, createStore, del, entries, get, set, setMany } from 'idb-keyval'
import type { Ports } from '@/application/ports'
import { WORKSHOP_DEFAULT } from '@/domain/cabinet'
import type { Catalog } from '@/domain/catalog'
import type { Finance } from '@/domain/finance'
import { collectMaster, type MasterData } from '@/domain/master'
import type { CompanySettings, Project } from '@/domain/project'
import { newId } from '@/lib/id'
import { seedCatalog } from './catalogSeed'
import { seedFinance } from './financeSeed'
import { drawPlan } from './planDrawing'
import { seedMaster } from './masterSeed'
import { planReader } from './planReader'
import { session } from './session'
import { seedProjects, seedSettings } from './projectSeed'

const PROJECT = 'project:'
const FILE = 'file:'
/** Raise it when `toEnglish` learns more texts, so browsers translate their data again. */
const ENGLISH = 2

/** Keeps everything in this browser's IndexedDB. A server adapter only has to fill the same ports. */
export function createLocalPorts(): Ports {
  const store = createStore('redroom', 'data')
  const now = () => new Date().toISOString()

  async function seed() {
    const catalog = seedCatalog()
    const projects = seedProjects(catalog, now())
    const files: [string, Blob][] = []
    for (const project of projects) {
      const floor = project.design.floors[0]
      if (!floor?.walls.length) continue
      const { image, origin, width, height, mmPerPx } = drawPlan(floor)
      const imageId = newId('file')
      files.push([FILE + imageId, image])
      floor.plan = { imageId, ...origin, width, height, mmPerPx, calibrated: true, opacity: 0.35, visible: false }
    }
    await setMany([['catalog', catalog], ['settings', seedSettings], ['master', seedMaster], ['finance', seedFinance(projects, now())], ...projects.map((p): [string, Project] => [PROJECT + p.id, p]), ...files, ['seeded', true], ['english', ENGLISH]], store)
  }

  let ready: Promise<void> | undefined
  /** Browsers that used an older Redroom get the parts it lacked, built from the projects and catalog they hold. */
  async function upgrade() {
    if ((await get('english', store)) !== ENGLISH) {
      const { toEnglish } = await import('./toEnglish')
      const stored = (await entries<string, unknown>(store)).filter(([key]) => !key.startsWith(FILE))
      await setMany([...stored.map(([key, value]): [string, unknown] => [key, toEnglish(value)]), ['english', ENGLISH]], store)
    }
    const [master, finance] = await Promise.all([get('master', store), get('finance', store)])
    if (master && finance) return
    const [stored, catalog, settings] = await Promise.all([entries<string, Project>(store), get<Catalog>('catalog', store), get<CompanySettings>('settings', store)])
    const projects = stored.flatMap(([key, value]) => (key.startsWith(PROJECT) ? [value] : []))
    if (!finance) await set('finance', seedFinance(projects, now()), store)
    if (!master && catalog) await set('master', collectMaster(projects, catalog, settings?.designer ?? '', () => newId('master')), store)
  }
  const open = () => (ready ??= get('seeded', store).then((done) => (done ? upgrade() : seed())))
  async function must<T>(key: string): Promise<T> {
    await open()
    const value = await get<T>(key, store)
    if (value === undefined) throw new Error('The Redroom data in this browser is damaged. Open Settings, then restore the sample data.')
    return value
  }

  return {
    clock: { now },
    projects: {
      async list() {
        await open()
        return (await entries<string, Project>(store)).flatMap(([key, value]) => (key.startsWith(PROJECT) ? [value] : []))
      },
      async get(id) {
        await open()
        return (await get<Project>(PROJECT + id, store)) ?? null
      },
      save: (project) => set(PROJECT + project.id, project, store),
      remove: (id) => del(PROJECT + id, store),
    },
    // A catalog saved before custom furniture was editable lacks these two parts.
    catalog: { get: async () => ({ cabinets: seedCatalog().cabinets, workshop: WORKSHOP_DEFAULT, ...(await must<Omit<Catalog, 'cabinets' | 'workshop'> & Partial<Catalog>>('catalog')) }), save: (catalog) => set('catalog', catalog, store) },
    master: { get: () => must<MasterData>('master'), save: (master) => set('master', master, store) },
    finance: { get: () => must<Finance>('finance'), save: (finance) => set('finance', finance, store) },
    settings: { get: () => must<CompanySettings>('settings'), save: (settings) => set('settings', settings, store) },
    files: {
      async put(file) {
        const id = newId('file')
        await set(FILE + id, file, store)
        return id
      },
      async get(id) {
        return (await get<Blob>(FILE + id, store)) ?? null
      },
      remove: (id) => del(FILE + id, store),
    },
    session,
    plans: planReader,
    async reset() {
      await clear(store)
      ready = seed()
      await ready
    },
  }
}
