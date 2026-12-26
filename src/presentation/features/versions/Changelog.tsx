import { Aperture, Download, FileText, GitCommitVertical, PencilRuler, UserRound, type LucideIcon } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { toCsv } from '@/lib/csv'
import { cn } from '@/lib/cn'
import { date } from '@/lib/format'
import { historyOf, LOG_LABEL, type LogEntry, type LogKind } from '@/domain/changelog'
import type { Project } from '@/domain/project'
import { useIsOwner } from '../../hooks/useAccount'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { download, fileName } from '../../ui/download'
import { FilterChips } from '../../ui/FilterChips'
import { ALL_ICON } from '../../ui/icons'
import { EmptyState } from '../../ui/States'
import { CHANGE_KINDS, CHANGE_MARK } from './changeMark'

const ICON: Record<LogKind, LucideIcon> = { design: PencilRuler, revision: GitCommitVertical, client: UserRound, render: Aperture, project: FileText }
const KINDS = Object.keys(LOG_LABEL) as LogKind[]
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
/** "3 added, 1 removed" */
const summary = (entry: LogEntry) =>
  entry.changes
    ? CHANGE_KINDS.map((kind) => [entry.changes!.filter((c) => c.kind === kind).length, CHANGE_MARK[kind].label.toLowerCase()] as const).filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`).join(', ')
    : (entry.detail ?? '')

export function LogList({ entries, projectId }: { entries: readonly LogEntry[]; projectId: string }) {
  return (
    <ol className="space-y-1">
      {entries.map((entry) => {
        const Icon = ICON[entry.kind]
        return (
          <li key={entry.id} className="flex gap-3 py-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-raised"><Icon aria-hidden className="size-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{entry.revisionId ? <Link to={`/projects/${projectId}/versions?to=${entry.revisionId}`} className="hover:underline">{entry.title}</Link> : entry.title}</p>
              <p className="text-xs text-muted"><time dateTime={entry.at} className="tabular">{date(entry.at)}, {clock(entry.at)}</time>{entry.by && ` by ${entry.by}`}{summary(entry) && `. ${summary(entry)}`}</p>
              {entry.changes && (
                <details className="mt-1 text-sm">
                  <summary className="cursor-pointer text-xs font-semibold">See details</summary>
                  <ul className="mt-1 max-h-72 space-y-1 overflow-y-auto">
                    {entry.changes.map((c) => {
                      const { icon: Mark, tone, label } = CHANGE_MARK[c.kind]
                      return <li key={c.id} className="flex items-start gap-2 text-xs"><Mark aria-label={label} className={cn('mt-px size-3.5 shrink-0', tone)} /><span>{c.label}{c.detail && <span className="text-muted">, {c.detail}</span>}</span></li>
                    })}
                  </ul>
                </details>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** All that happened to one project, by day. */
export function Changelog({ project }: { project: Project }) {
  const [params, setParams] = useSearchParams()
  const history = historyOf(project, useIsOwner())
  const kind = KINDS.find((k) => k === params.get('log')) ?? 'all'
  const shown = history.filter((e) => kind === 'all' || e.kind === kind)
  const days = [...new Set(shown.map((e) => date(e.at)))]
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <FilterChips<LogKind | 'all'> label="Event type" value={kind} onChange={(k) => setParams((p) => {
          p.set('log', k)
          return p
        }, { replace: true })} options={[{ value: 'all', label: 'All', icon: ALL_ICON, count: history.length }, ...KINDS.map((value) => ({ value, label: LOG_LABEL[value], icon: ICON[value], count: history.filter((e) => e.kind === value).length }))]} />
        <Button size="sm" disabled={shown.length === 0} onClick={() => download(`${fileName(project.code, 'changelog')}.csv`, toCsv([['Time', 'By', 'Type', 'Event', 'Details', 'Part'], ...shown.map((e) => [e.at, e.by ?? '', LOG_LABEL[e.kind], e.title, summary(e), e.changes?.map((c) => `${CHANGE_MARK[c.kind].label} ${c.label}`).join('; ') ?? ''])]))}><Download aria-hidden className="size-3.5" />Download CSV</Button>
      </div>
      {shown.length === 0
        ? <EmptyState title={`No ${kind === 'all' ? '' : `${LOG_LABEL[kind].toLowerCase()} `}entries yet`}>Redroom records changes every time the project is saved.</EmptyState>
        : days.map((day) => (
          <section key={day} className="border-t border-line pt-4 pb-2 first-of-type:border-0 first-of-type:pt-0">
            <h2 className="mb-1 text-xs font-semibold text-muted">{day}</h2>
            <LogList entries={shown.filter((e) => date(e.at) === day)} projectId={project.id} />
          </section>
        ))}
    </Card>
  )
}
