import type { LogEntry } from './changelog'
import type { Design } from './design'
import { diffDesigns } from './designDiff'
import type { Estimate, Rates } from './estimate'

export type Stage = 'brief' | 'design' | 'review' | 'revise' | 'approved'
export type RevisionStatus = 'saved' | 'sent' | 'approved' | 'changes'

export type Discipline = 'interior' | 'architecture' | 'plumbing' | 'electrical'
export const DISCIPLINE: Record<Discipline, string> = { interior: 'Interior design', architecture: 'Architecture', plumbing: 'Plumbing', electrical: 'Electrical' }

export interface Brief {
  /** Absent on projects made when the studio only did interiors. Read it through `disciplineOf`. */
  discipline?: Discipline
  name: string
  client: string
  location: string
  type: string
  style: string
  needs: string
  /** What the client can spend, tax included. */
  targetBudget: number
}

/** A frozen copy of design and prices. Later catalog price changes never touch it. */
export interface Revision {
  id: string
  number: number
  note: string
  createdAt: string
  status: RevisionStatus
  design: Design
  estimate: Estimate
  decision: { by: string; note: string; at: string } | null
  /** Number of the revision this one was drawn from. Absent on the first and on older records. */
  base?: number
  /** Who saved it. Absent on records from before accounts existed. */
  by?: string
}

/** A finished 3D picture. `revision` is null when it shows the working design. */
export interface Render {
  id: string
  imageId: string
  title: string
  width: number
  height: number
  revision: number | null
  createdAt: string
  by?: string
}

export interface Project extends Brief {
  id: string
  code: string
  rates: Rates
  design: Design
  /** Names from the employee list. Absent on projects made before teams existed. */
  team?: string[]
  revisions: Revision[]
  /** Number of the revision the working design continues from. */
  base?: number
  renders?: Render[]
  /** Edits that no other record dates. Read it through `historyOf`. */
  log?: LogEntry[]
  createdAt: string
  createdBy?: string
  updatedAt: string
}

export interface CompanySettings {
  name: string
  address: string
  phone: string
  designer: string
  rates: Rates
  /** Days a quotation stays valid. */
  validDays: number
}

export const STAGE_LABEL: Record<Stage, string> = { brief: 'Brief', design: 'Design', review: 'Waiting for client', revise: 'Needs revision', approved: 'Approved' }
export const STAGES = Object.keys(STAGE_LABEL) as Stage[]
export const REVISION_LABEL: Record<RevisionStatus, string> = { saved: 'Saved', sent: 'Sent', approved: 'Approved', changes: 'Changes requested' }


export const disciplineOf = (brief: Pick<Brief, 'discipline'>): Discipline => brief.discipline ?? 'interior'

export const latestShared = (project: Project) => project.revisions.findLast((r) => r.status !== 'saved') ?? null
export const approvedRevision = (project: Project) => project.revisions.findLast((r) => r.status === 'approved') ?? null

export function stageOf(project: Project): Stage {
  const shared = latestShared(project)
  if (shared) return shared.status === 'sent' ? 'review' : shared.status === 'changes' ? 'revise' : 'approved'
  return project.design.floors.some((f) => f.walls.length > 0) ? 'design' : 'brief'
}

/** Names the first thing missing from a brief, or returns null. */
export function briefProblem(brief: Brief): string | null {
  if (!brief.name.trim()) return 'Enter the project name.'
  if (!brief.client.trim()) return 'Enter the client name.'
  if (!(brief.targetBudget > 0)) return 'Enter a target budget above zero.'
  return null
}

export function ratesProblem(rates: Rates): string | null {
  if (!(rates.overhead >= 0 && rates.overhead <= 1)) return 'Overhead must be 0 to 100%.'
  if (!(rates.margin >= 0 && rates.margin <= 0.8)) return 'Margin must be 0 to 80%.'
  if (!(rates.tax >= 0 && rates.tax <= 0.5)) return 'VAT must be 0 to 50%.'
  return null
}

function pushRevision(project: Project, design: Design, estimate: Estimate, note: string, id: string, now: string): Project {
  const number = project.revisions.length + 1
  const revision: Revision = { id, number, note: note.trim(), createdAt: now, status: 'saved', design, estimate, decision: null, base: project.base ?? project.revisions.at(-1)?.number }
  return { ...project, design, base: number, revisions: [...project.revisions, revision], updatedAt: now }
}

export function addRevision(project: Project, design: Design, estimate: Estimate, note: string, id: string, now: string): Project {
  if (estimate.lines.length === 0) throw new Error('The design is empty. Add materials or furniture before you save a revision.')
  return pushRevision(project, design, estimate, note, id, now)
}

/** Makes an older revision the working design. Work that no revision holds yet is locked in one first. */
export function restoreRevision(project: Project, revisionId: string, current: Estimate, id: string, now: string): Project {
  const target = project.revisions.find((r) => r.id === revisionId)
  if (!target) throw new Error('Revision not found.')
  const kept = project.revisions.some((r) => diffDesigns(r.design, project.design).length === 0)
  const safe = kept ? project : pushRevision(project, project.design, current, `Saved automatically before restoring revision ${target.number}`, id, now)
  return { ...safe, design: target.design, base: target.number, updatedAt: now }
}

export interface Version {
  id: string
  label: string
  /** Null for the working design. */
  revision: Revision | null
  design: Design
}

export const LIVE = 'live'
/** The working design first, then revisions from new to old. */
export const versionsOf = (project: Project): Version[] => [
  { id: LIVE, label: 'Current design', revision: null, design: project.design },
  ...project.revisions.toReversed().map((r) => ({ id: r.id, label: `Revision ${r.number}`, revision: r, design: r.design })),
]
/** Pictures of one version, newest first. */
export const rendersOf = (project: Project, version: Version) => (project.renders ?? []).filter((r) => r.revision === (version.revision?.number ?? null))

/** Sends one revision to the client. An older one still waiting is withdrawn, so the client sees a single offer. */
export function sendRevision(project: Project, id: string, now: string): Project {
  const target = project.revisions.find((r) => r.id === id)
  if (!target) throw new Error('Revision not found.')
  if (target.status !== 'saved') throw new Error(`Revision ${target.number} was already sent.`)
  const newer = project.revisions.find((r) => r.number > target.number && r.status !== 'saved')
  if (newer) throw new Error(`Revision ${newer.number} is newer and already with the client.`)
  return {
    ...project,
    updatedAt: now,
    revisions: project.revisions.map((r) => (r.id === id ? { ...r, status: 'sent' as const } : r.status === 'sent' ? { ...r, status: 'saved' as const } : r)),
  }
}

export function decideRevision(project: Project, id: string, approve: boolean, by: string, note: string, now: string): Project {
  const target = project.revisions.find((r) => r.id === id)
  if (target?.status !== 'sent') throw new Error('This revision is not waiting for a decision.')
  if (!by.trim()) throw new Error('Enter the name of the person deciding.')
  if (!approve && !note.trim()) throw new Error('Write what needs to change.')
  return {
    ...project,
    updatedAt: now,
    revisions: project.revisions.map((r) => (r.id === id ? { ...r, status: approve ? 'approved' : 'changes', decision: { by: by.trim(), note: note.trim(), at: now } } : r)),
  }
}
