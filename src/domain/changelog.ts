import { percent, rupiah } from '@/lib/format'
import type { Design } from './design'
import { diffDesigns, type ChangeKind } from './designDiff'
import type { Rates } from './estimate'
import { DISCIPLINE, disciplineOf, type Brief, type Project } from './project'

export type LogKind = 'design' | 'revision' | 'client' | 'render' | 'project'
export const LOG_LABEL: Record<LogKind, string> = { design: 'Design', revision: 'Revision', client: 'Client', render: 'Render', project: 'Project data' }

interface LogChange {
  id: string
  kind: ChangeKind
  label: string
  detail: string
}

export interface LogEntry {
  id: string
  at: string
  kind: LogKind
  title: string
  detail?: string
  /** Revision this entry belongs to, so the reader can open it. */
  revisionId?: string
  /** Who did it. Missing on entries from before accounts existed. */
  by?: string
  /** Parts touched in one stretch of drawing. */
  changes?: LogChange[]
}

/** Drawing without a pause this long counts as one entry. */
const SESSION_MS = 30 * 60_000

export const logged = (project: Project, entry: Omit<LogEntry, 'at'>, now: string): Project => ({ ...project, log: [...(project.log ?? []), { ...entry, at: now }], updatedAt: now })

/** Folds later edits into earlier ones, so a part added and then moved reads as added, and one added then deleted disappears. */
function mergeChanges(before: readonly LogChange[], after: readonly LogChange[]): LogChange[] {
  const merged = new Map(before.map((c) => [c.id, c]))
  for (const next of after) {
    const old = merged.get(next.id)
    if (!old) merged.set(next.id, next)
    else if ((old.kind === 'added' && next.kind === 'removed') || (old.kind === 'removed' && next.kind === 'added')) merged.delete(next.id)
    else if (old.kind === 'added') merged.set(next.id, { ...next, kind: 'added', detail: '' })
    else merged.set(next.id, next.kind === 'changed' && next.detail !== old.detail ? { ...next, detail: 'edited several times' } : next)
  }
  return [...merged.values()]
}

/** Stores a design and notes what it changed. Autosaves of one person's drawing session share an entry. */
export function saveDesign(project: Project, design: Design, id: string, now: string, by?: string): Project {
  const next = { ...project, design, updatedAt: now }
  const changes = diffDesigns(project.design, design).map(({ id: part, kind, label, detail }): LogChange => ({ id: part, kind, label, detail }))
  if (changes.length === 0) return next
  const log = project.log ?? []
  const last = log.at(-1)
  const revisedAt = project.revisions.at(-1)?.createdAt ?? ''
  const same = last?.kind === 'design' && last.by === by && last.changes && last.at > revisedAt && Date.parse(now) - Date.parse(last.at) < SESSION_MS
  if (!same) return logged(next, { id, kind: 'design', title: 'Design edited in the studio', changes }, now)
  const merged = mergeChanges(last.changes!, changes)
  return { ...next, log: [...log.slice(0, -1), ...(merged.length ? [{ ...last, at: now, changes: merged }] : [])] }
}

/** Puts a name on the entries, revisions and renders that `after` has and `before` lacks. */
export function signed(before: Project, after: Project, by: string): Project {
  const sign = <T extends { id: string; by?: string }>(old: readonly T[] = [], items: T[]) => items.map((i) => (old.some((o) => o.id === i.id) ? i : { ...i, by }))
  return {
    ...after,
    revisions: sign(before.revisions, after.revisions),
    ...(after.log && { log: sign(before.log, after.log) }),
    ...(after.renders && { renders: sign(before.renders, after.renders) }),
  }
}

const FIELDS: Record<keyof Brief, string> = { discipline: 'Project type', name: 'Name', client: 'Client', location: 'Location', type: 'Property type', style: 'Style', needs: 'Room needs', targetBudget: 'Target budget' }

/** What an edited brief says differently. Empty when nothing changed. */
export function briefChanges(before: Brief, after: Brief): string {
  const read = (brief: Brief, key: keyof Brief) => (key === 'targetBudget' ? rupiah(brief.targetBudget) : key === 'discipline' ? DISCIPLINE[disciplineOf(brief)] : (brief[key] ?? ''))
  return (Object.keys(FIELDS) as (keyof Brief)[])
    .filter((key) => read(before, key) !== read(after, key))
    .map((key) => (key === 'needs' ? 'Room needs rewritten' : `${FIELDS[key]} ${read(before, key) || 'empty'} to ${read(after, key) || 'empty'}`))
    .join(', ')
}

export function rateChanges(before: Rates, after: Rates): string {
  return ([['overhead', 'Overhead'], ['margin', 'Margin'], ['tax', 'VAT']] as const)
    .filter(([key]) => before[key] !== after[key])
    .map(([key, label]) => `${label} ${percent(before[key])} to ${percent(after[key])}`)
    .join(', ')
}

export function teamChanges(before: readonly string[], after: readonly string[]): string {
  const [joined, left] = [after.filter((n) => !before.includes(n)), before.filter((n) => !after.includes(n))]
  return [joined.length && `${joined.join(', ')} joined`, left.length && `${left.join(', ')} left`].filter(Boolean).join('. ')
}

export const RATES_CHANGED = 'Rates edited'

/** Everything that happened to a project, newest first. Revisions, decisions and renders come from their own records. Changed rates spell out the margin, so callers can leave them out. */
export function historyOf(project: Project, withRates = true): LogEntry[] {
  return [
    { id: 'created', at: project.createdAt, kind: 'project' as const, title: 'Project created', by: project.createdBy },
    ...project.revisions.flatMap((r): LogEntry[] => [
      { id: r.id, at: r.createdAt, kind: 'revision', title: `Revision ${r.number} saved`, detail: [rupiah(r.estimate.total), r.note].filter(Boolean).join(', '), revisionId: r.id, by: r.by },
      ...(r.decision ? [{ id: `${r.id}-decision`, at: r.decision.at, kind: 'client' as const, title: r.status === 'approved' ? `Revision ${r.number} approved` : `Client asked for changes to revision ${r.number}`, detail: [r.decision.by, r.decision.note].filter(Boolean).join(': '), revisionId: r.id }] : []),
    ]),
    ...(project.renders ?? []).map((r) => ({ id: r.id, at: r.createdAt, kind: 'render' as const, title: `Render ${r.title}`, detail: `${r.width} × ${r.height}`, by: r.by })),
    ...(project.log ?? []).filter((e) => withRates || e.title !== RATES_CHANGED),
  ].toSorted((a, b) => b.at.localeCompare(a.at))
}
