import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { seedFinance } from '@/infrastructure/local/financeSeed'
import { seedMaster } from '@/infrastructure/local/masterSeed'
import { seedProjects } from '@/infrastructure/local/projectSeed'
import { entriesOf, LIST_KINDS, LISTS, removeEntry, saveEntry, type ListKind, type ListSources } from './lists'

const NOW = '2026-06-10T03:00:00.000Z'
const projects = seedProjects(seedCatalog(), NOW)
const sources: ListSources = { master: seedMaster, projects, finance: seedFinance(projects, NOW) }
const names = (kind: ListKind, from: ListSources) => entriesOf(kind, from).map((e) => e.name)

describe('lists', () => {
  it('starts with the first choices and counts who uses them', () => {
    for (const kind of LIST_KINDS) expect(names(kind, sources)).toEqual(expect.arrayContaining([...LISTS[kind].first]))
    expect(entriesOf('styles', sources).find((e) => e.name === 'Japandi')!.used.map((u) => u.id)).toContain('prj-apartemen')
  })

  it('lists a name that a record carries but nobody added', () => {
    const odd = { ...sources, projects: [{ ...projects[0]!, type: 'Villa' }] }
    expect(entriesOf('propertyTypes', odd).at(-1)).toMatchObject({ name: 'Villa', used: [{ id: projects[0]!.id }] })
  })

  it('adds a trimmed name and refuses an empty or known one', () => {
    expect(names('styles', saveEntry('styles', null, ' Wabi-sabi ', sources))).toContain('Wabi-sabi')
    expect(() => saveEntry('styles', null, ' ', sources)).toThrow('Enter the design style')
    expect(() => saveEntry('styles', null, 'japandi', sources)).toThrow('already in the list')
    expect(() => saveEntry('styles', 'Tropical', 'Japandi', sources)).toThrow('already in the list')
  })

  it.each(LIST_KINDS)('renames a used %s in every record', (kind) => {
    const { name, used } = entriesOf(kind, sources).find((e) => e.used.length > 0)!
    const next = saveEntry(kind, name, 'Renamed', sources)
    expect(names(kind, next)).not.toContain(name)
    expect(entriesOf(kind, next).find((e) => e.name === 'Renamed')!.used).toEqual(used)
  })

  it('changes only the capitals of a name', () => {
    expect(names('styles', saveEntry('styles', 'Japandi', 'JAPANDI', sources))).toContain('JAPANDI')
  })

  it('deletes a free name, and keeps one that is used or the last', () => {
    expect(names('styles', removeEntry('styles', 'Tropical', { ...sources, projects: [] }))).not.toContain('Tropical')
    expect(() => removeEntry('styles', 'Japandi', sources)).toThrow('Japandi is still used in')
    const one: ListSources = { ...sources, projects: [], master: { ...seedMaster, lists: { styles: ['Japandi'] } } }
    expect(() => removeEntry('styles', 'Japandi', one)).toThrow('at least one choice')
  })
})
