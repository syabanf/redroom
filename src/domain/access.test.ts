import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { seedMaster } from '@/infrastructure/local/masterSeed'
import { seedProjects } from '@/infrastructure/local/projectSeed'
import { accountsOf, canOpen, canReview, OWNER, startPage } from './access'
import { historyOf, logged, RATES_CHANGED } from './changelog'

const accounts = accountsOf(seedMaster)
const designer = accounts.find((a) => a.role === 'designer')!
const client = accounts.find((a) => a.name === 'Rina Halim')!

describe('access', () => {
  it('keeps money, people and settings for the owner', () => {
    for (const path of ['/finance', '/contracts/a', '/invoices/a', '/master', '/import', '/settings', '/portal/client-0', '/Finance', '//finance']) {
      expect(canOpen(OWNER, path), path).toBe(true)
      expect(canOpen(designer, path), path).toBe(false)
    }
    for (const path of ['/', '/projects', '/projects/a/studio', '/projects/a/budget', '/catalog', '/review/a/b']) expect(canOpen(designer, path), path).toBe(true)
  })

  it('shows a client only their own portal', () => {
    expect(canOpen(client, `/portal/${client.id}`)).toBe(true)
    for (const path of ['/', '/projects/prj-apartemen', '/portal', '/portal/client-1', '/catalog']) expect(canOpen(client, path), path).toBe(false)
  })

  it('shows a client only their own revisions that were sent', () => {
    const project = seedProjects(seedCatalog(), '2026-01-10T03:00:00.000Z').find((p) => p.client === client.name)!
    const sent = project.revisions[0]!
    expect(canReview(client, project, sent)).toBe(true)
    expect(canReview(client, project, { ...sent, status: 'saved' })).toBe(false)
    expect(canReview(client, { ...project, client: 'Orang lain' }, sent)).toBe(false)
  })

  it('returns to the page that was asked for only when the role may open it', () => {
    expect(startPage(OWNER, '/finance?tab=contracts')).toBe('/finance?tab=contracts')
    expect(startPage(designer, '/finance')).toBe('/')
    expect(startPage(OWNER, '//example.com')).toBe('/')
    expect(startPage(client, '/projects')).toBe(`/portal/${client.id}`)
  })

  it('hides the margin history from the design team', () => {
    const [project] = seedProjects(seedCatalog(), '2026-01-10T03:00:00.000Z')
    const changed = logged(project!, { id: 'x', kind: 'project', title: RATES_CHANGED, detail: 'Margin 20% to 25%' }, '2026-01-11T03:00:00.000Z')
    expect(historyOf(changed).some((e) => e.id === 'x')).toBe(true)
    expect(historyOf(changed, false).some((e) => e.id === 'x')).toBe(false)
  })
})
