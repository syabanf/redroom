import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { seedProjects } from '@/infrastructure/local/projectSeed'
import { briefChanges, historyOf, saveDesign, teamChanges } from './changelog'
import type { Design, PlacedItem } from './design'
import { estimate } from './estimate'
import { addRevision } from './project'

const T = (minute: number) => new Date(Date.UTC(2026, 5, 30, 8, minute)).toISOString()
const catalog = seedCatalog()
const start = { ...seedProjects(catalog, T(0)).find((p) => p.id === 'prj-dapur')!, revisions: [], base: undefined, log: undefined }
const items = (design: Design, edit: (items: PlacedItem[]) => PlacedItem[]): Design => ({ floors: design.floors.map((f) => ({ ...f, items: edit(f.items) })) })
const extra = { ...start.design.floors[0]!.items[0]!, id: 'extra', name: 'New chair' }
const withExtra = items(start.design, (all) => [...all, extra])

describe('changelog', () => {
  it('keeps one drawing session in one entry', () => {
    const added = saveDesign(start, withExtra, 'a', T(1))
    const moved = saveDesign(added, items(withExtra, (all) => all.map((i) => (i.id === 'extra' ? { ...i, x: i.x + 500 } : i))), 'b', T(5))
    expect(moved.log).toHaveLength(1)
    expect(moved.log![0]).toMatchObject({ at: T(5), changes: [{ kind: 'added', label: 'New chair' }] })
  })

  it('drops an entry that ends where it began', () => {
    expect(saveDesign(saveDesign(start, withExtra, 'a', T(1)), start.design, 'b', T(2)).log).toEqual([])
  })

  it('opens a new entry after a pause or a revision', () => {
    const added = saveDesign(start, withExtra, 'a', T(1))
    expect(saveDesign(added, start.design, 'b', T(50)).log).toHaveLength(2)
    const locked = addRevision(added, withExtra, estimate(withExtra, catalog, start.rates), 'awal', 'r1', T(2))
    expect(saveDesign(locked, start.design, 'b', T(3)).log).toHaveLength(2)
  })

  it('ignores a save without changes', () => {
    expect(saveDesign(start, structuredClone(start.design), 'a', T(1)).log).toBeUndefined()
  })

  it('lists revisions and edits from new to old', () => {
    const locked = addRevision(saveDesign(start, withExtra, 'a', T(1)), withExtra, estimate(withExtra, catalog, start.rates), 'awal', 'r1', T(2))
    expect(historyOf(locked).slice(0, 2).map((e) => e.title)).toEqual(['Revision 1 saved', 'Design edited in the studio'])
  })

  it('names what changed in a brief and a team', () => {
    expect(briefChanges(start, { ...start, targetBudget: 200_000_000 })).toMatch(/^Target budget Rp .* to Rp 200,000,000$/)
    expect(briefChanges(start, start)).toBe('')
    expect(teamChanges(['Ayu', 'Joko'], ['Ayu', 'Dimas'])).toBe('Dimas joined. Joko left')
  })
})
