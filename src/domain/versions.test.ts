import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { seedProjects } from '@/infrastructure/local/projectSeed'
import { diffDesigns } from './designDiff'
import { estimate } from './estimate'
import { addRevision, restoreRevision, type Project } from './project'

const NOW = '2026-06-30T08:00:00.000Z'
const catalog = seedCatalog()
const price = (p: Project) => estimate(p.design, catalog, p.rates)
const start = { ...seedProjects(catalog, NOW).find((p) => p.id === 'prj-dapur')!, revisions: [], base: undefined }
const locked = addRevision(start, start.design, price(start), 'awal', 'r1', NOW)
const without = (p: Project): Project => ({ ...p, design: { floors: p.design.floors.map((f) => ({ ...f, items: f.items.slice(1) })) } })

describe('design diff', () => {
  it('finds nothing between equal designs', () => {
    expect(diffDesigns(start.design, structuredClone(start.design))).toEqual([])
  })

  it('names added, removed, moved and resized objects', () => {
    const [floor] = start.design.floors
    const [first, second, ...rest] = floor!.items
    const after = { floors: [{ ...floor!, items: [{ ...second!, x: second!.x + 500, w: second!.w + 100 }, ...rest, { ...first!, id: 'baru' }] }] }
    const changes = diffDesigns(start.design, after)
    expect(changes.map((c) => c.kind).sort()).toEqual(['added', 'changed', 'removed'])
    expect(changes.find((c) => c.kind === 'changed')!.detail).toMatch(/^moved, size .* to /)
  })

  it('reports every part of a floor that only one version has', () => {
    const extra = { ...start.design.floors[0]!, id: 'lantai-2', name: 'Floor 2', items: [], rooms: [], openings: [] }
    const changes = diffDesigns(start.design, { floors: [...start.design.floors, extra] })
    expect(changes).toHaveLength(extra.walls.length + 1)
    expect(changes.every((c) => c.kind === 'added' && c.floor === 'Floor 2')).toBe(true)
  })
})

describe('restoring a revision', () => {
  it('locks unsaved work in a revision before it goes back', () => {
    const edited = without(locked)
    const restored = restoreRevision(edited, 'r1', price(edited), 'r2', NOW)
    expect(restored.revisions.map((r) => r.number)).toEqual([1, 2])
    expect(restored.revisions[1]!.design).toBe(edited.design)
    expect(restored.design).toBe(locked.revisions[0]!.design)
  })

  it('adds nothing when a revision already holds the work', () => {
    expect(restoreRevision(locked, 'r1', price(locked), 'r2', NOW).revisions).toHaveLength(1)
  })

  it('records which revision the next one came from', () => {
    const second = addRevision(without(locked), without(locked).design, price(without(locked)), '', 'r2', NOW)
    const back = restoreRevision(second, 'r1', price(second), 'r3', NOW)
    const third = addRevision(back, back.design, price(back), '', 'r3', NOW)
    expect(third.revisions.map((r) => r.base)).toEqual([undefined, 1, 1])
  })
})
