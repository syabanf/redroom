import { dayOf } from '@/lib/day'
import { newId } from '@/lib/id'
import { cabinetProblem, type CabinetTemplate, type Workshop } from '@/domain/cabinet'
import type { Asset, Catalog, Material } from '@/domain/catalog'
import { accountsOf, type Account } from '@/domain/access'
import { briefChanges, logged, rateChanges, RATES_CHANGED, saveDesign, signed, teamChanges, type LogKind } from '@/domain/changelog'
import { centrePlan, emptyDesign, emptyFloor, type Design, type Floor, type PlanImage } from '@/domain/design'
import { detectWalls, type Detection } from '@/domain/detect'
import { addPayment, changeInvoice, issueInvoice, openOf, removeContract, removePayment, saveContract, setContractStatus, voidInvoice, type Contract, type ContractStatus, type Finance, type Payment } from '@/domain/finance'
import { add } from '@/domain/geometry'
import { estimate } from '@/domain/estimate'
import { entriesOf, LIST_KINDS, namesOf, removeEntry, saveEntry, type ListEntry, type ListKind, type ListSources } from '@/domain/lists'
import { masterProblem, mergeAssets, mergeMaster, mergePaints, MASTER_KINDS, sameName, usedBy, type ImportKind, type ImportRow, type MasterKind, type MasterRecord } from '@/domain/master'
import { addRevision, briefProblem, decideRevision, ratesProblem, restoreRevision, sendRevision, type Brief, type CompanySettings, type Project, type Render } from '@/domain/project'
import type { Ports, ReadPlan } from './ports'

/** Rough scale before calibration: assume the drawing is about 12 m wide. */
const GUESSED_WIDTH_MM = 12_000

export function createServices(ports: Ports) {
  // Reads and writes of projects run one after another, so an autosave never overwrites a revision.
  let queue: Promise<unknown> = Promise.resolve()
  function inOrder<T>(job: () => Promise<T>): Promise<T> {
    const run = queue.then(job, job)
    queue = run.catch(() => undefined)
    return run
  }

  async function mustGet(id: string): Promise<Project> {
    const project = await ports.projects.get(id)
    if (!project) throw new Error('Project not found. It may have been deleted.')
    return project
  }

  /** The signed-in account. Null for a visitor, and for someone whose record was deleted. */
  async function current(): Promise<Account | null> {
    const id = ports.session.get()
    return id ? (accountsOf(await ports.master.get()).find((a) => a.id === id) ?? null) : null
  }

  const update = (id: string, change: (project: Project, now: string, by?: string) => Project | Promise<Project>) =>
    inOrder(async () => {
      const [project, account] = await Promise.all([mustGet(id), current()])
      const changed = await change(project, ports.clock.now(), account?.name)
      const next = account ? signed(project, changed, account.name) : changed
      await ports.projects.save(next)
      return next
    })

  /** Adds a changelog line, unless `detail` says that nothing changed. */
  const note = (project: Project, now: string, kind: LogKind, title: string, detail: string, revisionId?: string) =>
    detail ? logged(project, { id: newId('log'), kind, title, detail, revisionId }, now) : project

  /** Names typed into a form join the master list, so nobody has to register them first. */
  async function remember(kind: MasterKind, names: readonly string[]) {
    const master = await ports.master.get()
    const fresh = names.map((n) => n.trim()).filter((n, i, all) => n && all.findIndex((x) => sameName(x, n)) === i && !master[kind].some((r) => sameName(r.name, n)))
    if (fresh.length === 0) return
    await ports.master.save({ ...master, [kind]: [...master[kind], ...fresh.map((name) => ({ id: newId('master'), name, detail: '', phone: '', email: '', address: '' }))] })
  }

  const settingsListeners = new Set<() => void>()
  async function saveSettings(settings: CompanySettings) {
    await ports.settings.save(settings)
    settingsListeners.forEach((notify) => notify())
  }

  /** A renamed record takes its projects or catalog items along. Frozen revisions keep the old name. */
  async function rename(kind: MasterKind, from: string, to: string) {
    const swap = (name: string) => (sameName(name, from) ? to : name)
    if (kind === 'suppliers') {
      const catalog = await ports.catalog.get()
      const move = <T extends { supplier: string }>(items: T[]) => items.map((i) => ({ ...i, supplier: swap(i.supplier) }))
      return ports.catalog.save({ ...catalog, assets: move(catalog.assets), materials: move(catalog.materials) })
    }
    for (const project of await ports.projects.list()) {
      await ports.projects.save(kind === 'clients' ? { ...project, client: swap(project.client) } : { ...project, team: project.team?.map(swap) })
    }
    if (kind === 'employees') {
      const settings = await ports.settings.get()
      await saveSettings({ ...settings, designer: swap(settings.designer) })
    }
  }

  const listSources = async (): Promise<ListSources> => {
    const [master, projects, finance] = await Promise.all([ports.master.get(), ports.projects.list(), ports.finance.get()])
    return { master, projects, finance }
  }
  /** Saves only what a list change touched. */
  const changeList = (change: (sources: ListSources) => ListSources) =>
    inOrder(async () => {
      const before = await listSources()
      const after = change(before)
      for (const [i, project] of after.projects.entries()) {
        const { type, style } = before.projects[i]!
        if (project.type !== type || project.style !== style) await ports.projects.save(project)
      }
      if (after.finance !== before.finance) await ports.finance.save(after.finance)
      await ports.master.save(after.master)
    })

  const today = () => dayOf(ports.clock.now())
  const changeFinance = (change: (finance: Finance) => Finance) => inOrder(async () => ports.finance.save(change(await ports.finance.get())))

  const saveCatalog = async (change: (catalog: Catalog) => Catalog) => {
    const next = change(await ports.catalog.get())
    await ports.catalog.save(next)
    await remember('suppliers', [...next.assets, ...next.materials].map((i) => i.supplier))
  }
  /** Projects whose design or revisions have such a floor. A client can still open an old revision, so it needs its catalog items. */
  const holding = async (uses: (floor: Floor) => boolean) => (await ports.projects.list()).filter((p) => [p, ...p.revisions].some((v) => v.design.floors.some(uses)))
  const refuseUsed = (used: Project[]) => {
    if (used.length) throw new Error(`Still used in a design or revision of ${used.map((p) => p.name).join(', ')}.`)
  }
  /** Replaces the item with the same id, or puts a new one first. */
  const upsert = <T extends { id: string }>(items: T[], item: T) => (items.some((i) => i.id === item.id) ? items.map((i) => (i.id === item.id ? item : i)) : [item, ...items])

  async function storePlan(plan: ReadPlan): Promise<PlanImage> {
    return {
      imageId: await ports.files.put(plan.image),
      x: 0,
      y: 0,
      width: plan.width,
      height: plan.height,
      mmPerPx: plan.mmPerPx ?? GUESSED_WIDTH_MM / plan.width,
      calibrated: plan.mmPerPx !== null,
      opacity: 0.6,
      visible: true,
    }
  }

  return {
    auth: {
      accounts: async () => accountsOf(await ports.master.get()),
      current,
      signIn: (account: Account) => ports.session.set(account.id),
      signOut: () => ports.session.set(null),
      onChange: ports.session.onChange,
    },
    projects: {
      list: () => inOrder(async () => (await ports.projects.list()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
      get: (id: string) => inOrder(() => mustGet(id)),
      create: (brief: Brief, plan: PlanImage | null) =>
        inOrder(async () => {
          const problem = briefProblem(brief)
          if (problem) throw new Error(problem)
          const now = ports.clock.now()
          const [existing, settings] = await Promise.all([ports.projects.list(), ports.settings.get()])
          const last = Math.max(0, ...existing.map((p) => Number(p.code.split('-')[1]) || 0))
          const design = emptyDesign()
          design.floors[0]!.plan = plan
          const project: Project = { ...brief, id: newId('prj'), code: `RR-${String(last + 1).padStart(3, '0')}`, rates: settings.rates, design, revisions: [], createdAt: now, createdBy: (await current())?.name, updatedAt: now }
          await ports.projects.save(project)
          await remember('clients', [project.client])
          return project
        }),
      updateBrief: (id: string, brief: Brief) =>
        update(id, async (project, now) => {
          const problem = briefProblem(brief)
          if (problem) throw new Error(problem)
          await remember('clients', [brief.client])
          return note({ ...project, ...brief, updatedAt: now }, now, 'project', 'Brief edited', briefChanges(project, brief))
        }),
      updateRates: (id: string, rates: Project['rates']) =>
        update(id, (project, now) => {
          const problem = ratesProblem(rates)
          if (problem) throw new Error(problem)
          return note({ ...project, rates, updatedAt: now }, now, 'project', RATES_CHANGED, rateChanges(project.rates, rates))
        }),
      updateTeam: (id: string, team: string[]) => update(id, (project, now) => note({ ...project, team, updatedAt: now }, now, 'project', 'Team edited', teamChanges(project.team ?? [], team))),
      /** Puts a drawing under an existing floor, or on a new one when `floorId` is null. */
      attachPlan: (id: string, plan: PlanImage, floorId: string | null) =>
        update(id, (project, now) => {
          const { floors } = project.design
          const target = floorId ?? newId('floor')
          const all = floorId ? floors : [...floors, { ...emptyFloor(`Floor ${floors.length + 1}`), id: target }]
          const design = { floors: all.map((f) => (f.id === target ? { ...f, plan: centrePlan(plan, f, all) } : f)) }
          return note({ ...project, design }, now, 'design', 'Floor plan imported', all.find((f) => f.id === target)?.name ?? '')
        }),
      saveDesign: (id: string, design: Design) => update(id, (project, now, by) => saveDesign(project, design, newId('log'), now, by)),
      saveRevision: (id: string, design: Design, note: string) =>
        update(id, async (project, now) => addRevision(project, design, estimate(design, await ports.catalog.get(), project.rates), note, newId('rev'), now)),
      sendRevision: (id: string, revisionId: string) => update(id, (project, now) => {
          const sent = sendRevision(project, revisionId, now)
          return note(sent, now, 'client', `Revision ${sent.revisions.find((r) => r.id === revisionId)!.number} sent`, `To ${project.client}`, revisionId)
        }),
      decide: (id: string, revisionId: string, approve: boolean, by: string, note: string) =>
        update(id, (project, now) => decideRevision(project, revisionId, approve, by, note, now)),
      restore: (id: string, revisionId: string) =>
        update(id, async (project, now) => {
          const restored = restoreRevision(project, revisionId, estimate(project.design, await ports.catalog.get(), project.rates), newId('rev'), now)
          return note(restored, now, 'revision', 'Design restored', `From revision ${restored.base}`, revisionId)
        }),
      addRender: async (id: string, image: Blob, render: Pick<Render, 'title' | 'width' | 'height' | 'revision'>) => {
        const imageId = await ports.files.put(image)
        return update(id, (project, now) => ({ ...project, renders: [{ ...render, id: newId('rnd'), imageId, createdAt: now }, ...(project.renders ?? [])], updatedAt: now }))
      },
      removeRender: async (id: string, render: Render) => {
        const project = await update(id, (p, now) => ({ ...p, renders: p.renders?.filter((r) => r.id !== render.id), updatedAt: now }))
        await ports.files.remove(render.imageId)
        return project
      },
      remove: (id: string) =>
        inOrder(async () => {
          const held = (await ports.finance.get()).contracts.filter((c) => c.projectId === id)
          if (held.length) throw new Error(`This project has contract ${held.map((c) => c.number).join(', ')}. Delete or move it first.`)
          await ports.projects.remove(id)
        }),
    },
    catalog: {
      get: () => ports.catalog.get(),
      saveAsset: (asset: Asset) =>
        inOrder(async () => {
          if (!asset.name.trim()) throw new Error('Enter the item name.')
          if (![asset.w, asset.d, asset.h].every((n) => n > 0)) throw new Error('Sizes must be above zero.')
          if (!(asset.price >= 0 && asset.installCost >= 0)) throw new Error('Prices can’t be negative.')
          await saveCatalog((catalog) => ({ ...catalog, assets: upsert(catalog.assets, asset) }))
        }),
      saveMaterial: (material: Material) =>
        inOrder(async () => {
          if (!material.name.trim()) throw new Error('Enter the material name.')
          if (!(material.pricePerM2 >= 0 && material.laborPerM2 >= 0 && material.waste >= 0)) throw new Error('Price and waste can’t be negative.')
          await saveCatalog((catalog) => ({ ...catalog, materials: upsert(catalog.materials, material) }))
        }),
      saveCabinet: (template: CabinetTemplate) =>
        inOrder(async () => {
          if (!template.name.trim()) throw new Error('Enter the furniture name.')
          const problem = cabinetProblem(template.spec)
          if (problem) throw new Error(problem)
          await saveCatalog((catalog) => ({ ...catalog, cabinets: upsert(catalog.cabinets, { ...template, name: template.name.trim() }) }))
        }),
      removeCabinet: (id: string) => inOrder(() => saveCatalog((catalog) => ({ ...catalog, cabinets: catalog.cabinets.filter((c) => c.id !== id) }))),
      saveWorkshop: (workshop: Workshop) => inOrder(() => saveCatalog((catalog) => ({ ...catalog, workshop }))),
      removeMaterial: (id: string) =>
        inOrder(async () => {
          refuseUsed(await holding((f) => f.rooms.some((r) => [r.floorId, r.wallId, r.ceilingId].includes(id)) || f.blocks?.some((b) => b.materialId === id) || f.items.some((i) => i.finishId === id || i.cabinet?.finishId === id)))
          const templates = (await ports.catalog.get()).cabinets.filter((t) => t.spec.finishId === id)
          if (templates.length) throw new Error(`Still used as the finish of ${namesOf(templates)}.`)
          await saveCatalog((catalog) => ({ ...catalog, materials: catalog.materials.filter((m) => m.id !== id) }))
        }),
      removeAsset: (id: string) =>
        inOrder(async () => {
          refuseUsed(await holding((f) => f.items.some((i) => i.assetId === id)))
          await saveCatalog((catalog) => ({ ...catalog, assets: catalog.assets.filter((a) => a.id !== id) }))
        }),
    },
    master: {
      /** The lists, with the projects or catalog items that name each record. */
      list: () =>
        inOrder(async () => {
          const [master, projects, catalog] = await Promise.all([ports.master.get(), ports.projects.list(), ports.catalog.get()])
          const withUse = (kind: MasterKind) => master[kind].map((record) => ({ record, used: usedBy(kind, record.name, projects, catalog) })).sort((a, b) => a.record.name.localeCompare(b.record.name, 'id'))
          return Object.fromEntries(MASTER_KINDS.map((kind) => [kind, withUse(kind)])) as Record<MasterKind, ReturnType<typeof withUse>>
        }),
      names: async (kind: MasterKind) => (await ports.master.get())[kind].map((r) => r.name).sort((a, b) => a.localeCompare(b, 'id')),
      save: (kind: MasterKind, draft: MasterRecord) =>
        inOrder(async () => {
          const master = await ports.master.get()
          const problem = masterProblem(kind, draft, master[kind])
          if (problem) throw new Error(problem)
          const record = { ...draft, name: draft.name.trim() }
          const old = master[kind].find((r) => r.id === record.id)
          await ports.master.save({ ...master, [kind]: upsert(master[kind], record) })
          if (old && old.name !== record.name) await rename(kind, old.name, record.name)
        }),
      remove: (kind: MasterKind, record: MasterRecord) =>
        inOrder(async () => {
          const used = usedBy(kind, record.name, await ports.projects.list(), await ports.catalog.get())
          if (used.length) throw new Error(`${record.name} is still used in ${namesOf(used)}.`)
          const master = await ports.master.get()
          await ports.master.save({ ...master, [kind]: master[kind].filter((r) => r.id !== record.id) })
        }),
    },
    /** The choices in forms: property types, styles, roles and so on. */
    lists: {
      all: () =>
        inOrder(async () => {
          const sources = await listSources()
          return Object.fromEntries(LIST_KINDS.map((kind) => [kind, entriesOf(kind, sources)])) as Record<ListKind, ListEntry[]>
        }),
      names: (kind: ListKind) => inOrder(async () => entriesOf(kind, await listSources()).map((e) => e.name)),
      add: (kind: ListKind, name: string) => changeList((s) => saveEntry(kind, null, name, s)),
      rename: (kind: ListKind, from: string, to: string) => changeList((s) => saveEntry(kind, from, to, s)),
      remove: (kind: ListKind, name: string) => changeList((s) => removeEntry(kind, name, s)),
    },
    finance: {
      /** Everything the money pages need, with today's date for due dates. */
      load: () => inOrder(async () => {
        const [finance, projects] = await Promise.all([ports.finance.get(), ports.projects.list()])
        return { finance, projects, today: today() }
      }),
      saveContract: (contract: Contract) => changeFinance((f) => saveContract(f, contract)),
      setStatus: (id: string, status: ContractStatus) => changeFinance((f) => setContractStatus(f, id, status)),
      removeContract: (id: string) => changeFinance((f) => removeContract(f, id)),
      markMilestone: (contractId: string, milestoneId: string, done: boolean) =>
        changeFinance((f) => ({ ...f, contracts: f.contracts.map((c) => (c.id === contractId ? { ...c, milestones: c.milestones.map((m) => (m.id === milestoneId ? { ...m, doneAt: done ? today() : null } : m)) } : c)) })),
      issue: (contractId: string, termId: string) => changeFinance((f) => issueInvoice(f, contractId, termId, newId('inv'), today())),
      pay: (invoiceId: string, payment: Omit<Payment, 'id'>) => changeFinance((f) => changeInvoice(f, invoiceId, (i) => addPayment(i, { ...payment, id: newId('pay') }, today()))),
      removePayment: (invoiceId: string, paymentId: string) => changeFinance((f) => removePayment(f, invoiceId, paymentId)),
      voidInvoice: (invoiceId: string) => changeFinance((f) => changeInvoice(f, invoiceId, voidInvoice)),
      claimPaid: (invoiceId: string, note: string) =>
        changeFinance((f) => changeInvoice(f, invoiceId, (i) => {
          if (openOf(i) <= 0) throw new Error('This invoice has nothing left to pay.')
          return { ...i, claim: { at: today(), note: note.trim() } }
        })),
    },
    /** Saves the rows without a problem. Known names are updated, new ones added. */
    importRows: (kind: ImportKind, rows: readonly ImportRow[]) =>
      inOrder(async () => {
        const good = rows.filter((r) => !r.problem)
        if (kind === 'assets') return saveCatalog((catalog) => ({ ...catalog, assets: mergeAssets(catalog.assets, good, () => newId('asset')) }))
        if (kind === 'paints') return saveCatalog((catalog) => ({ ...catalog, materials: mergePaints(catalog.materials, good, () => newId('paint')) }))
        const master = await ports.master.get()
        await ports.master.save({ ...master, [kind]: mergeMaster(kind, master[kind], good, () => newId('master')) })
      }),
    settings: {
      get: () => ports.settings.get(),
      /** Calls back after the company details change. Returns the function that stops it. */
      onChange: (listener: () => void) => {
        settingsListeners.add(listener)
        return () => {
          settingsListeners.delete(listener)
        }
      },
      save: async (settings: CompanySettings) => {
        const problem = settings.name.trim() ? ratesProblem(settings.rates) : 'Enter the company name.'
        if (problem) throw new Error(problem)
        await saveSettings(settings)
      },
    },
    plans: {
      read: ports.plans.read,
      sample: ports.plans.sample,
      store: storePlan,
      detect: async (plan: PlanImage): Promise<Detection> => {
        if (!plan.calibrated) throw new Error('Calibrate the scale first, so wall thickness and length read correctly.')
        const image = await ports.files.get(plan.imageId)
        if (!image) throw new Error('Plan image not found. Upload the plan again.')
        const pixels = await ports.plans.pixels(image, plan.width, plan.height)
        const found = detectWalls(pixels, plan.mmPerPx)
        return { ...found, walls: found.walls.map((w) => ({ ...w, a: add(w.a, plan), b: add(w.b, plan) })) }
      },
    },
    files: { put: ports.files.put, get: ports.files.get },
    reset: () => inOrder(ports.reset),
  }
}

export type Services = ReturnType<typeof createServices>
