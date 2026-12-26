import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { OWNER, type Account } from '@/domain/access'
import { GUIDE, guideFor, searchGuide, sectionsFor } from './content'
import { GUIDE_GROUPS } from './groups'

const SRC = join(import.meta.dirname, '../../..')
const code = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !f.includes('features/guide') && !f.includes('features/landing') && !f.includes('.test.'))
  .map((f) => readFileSync(join(SRC, f), 'utf8'))
  .join('\n')
/** The words stand alone in the code, as a whole button text or string. */
const isLabel = (text: string) => new RegExp(`[>'"\`}]\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[<'"\`{]`).test(code)
const router = readFileSync(join(SRC, 'app/router.tsx'), 'utf8')

describe('guide', () => {
  it('names only buttons and fields that exist', () => {
    const labels = [...JSON.stringify(GUIDE).matchAll(/“([^”]+)”/g)].map((m) => m[1]!)
    expect(labels.length).toBeGreaterThan(60)
    expect([...new Set(labels)].filter((l) => !isLabel(l))).toEqual([])
  })

  it('fills every chapter and gives each section its own id', () => {
    for (const { id } of GUIDE_GROUPS) expect(GUIDE.some((s) => s.group === id), id).toBe(true)
    const ids = [...GUIDE.map((s) => s.id), ...GUIDE_GROUPS.map((g) => g.id)].filter((id) => id !== 'settings')
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has help for every page behind the login', () => {
    const paths = [...router.matchAll(/path: '([^'*]+)'/g)].map((m) => `/${m[1]}`).filter((p) => !['/welcome', '/login'].includes(p))
    expect(paths.length).toBeGreaterThan(15)
    for (const path of paths) expect(GUIDE.some((s) => s.routes.includes(path.replace(/:\w+/g, ':id'))), path).toBe(true)
  })

  it('finds the sections of a page', () => {
    expect(sectionsFor('/projects/new')[0]!.id).toBe('project-list')
    expect(sectionsFor('/projects/prj-1/studio').map((s) => s.id)).toEqual(['studio', 'modeling', 'mep'])
    expect(sectionsFor('/somewhere/else')[0]!.id).toBe('first-steps')
  })

  it('hides finance and master data from the design team', () => {
    const designer: Account = { id: 'a', name: 'Ayu', role: 'designer', detail: '' }
    expect(guideFor(OWNER)).toHaveLength(GUIDE.length)
    expect(guideFor(designer).map((s) => s.group)).not.toContain('money')
    expect(guideFor(designer).map((s) => s.id)).not.toContain('master-lists')
  })

  it('searches for every word', () => {
    expect(searchGuide(GUIDE, 'record PAYMENT').map((s) => s.id)).toContain('contracts')
    expect(searchGuide(GUIDE, 'xyzzy')).toEqual([])
  })
})
