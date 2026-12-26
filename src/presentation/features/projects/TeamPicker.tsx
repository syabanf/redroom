import { plural } from '@/lib/format'
import { useEffect } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { byFit, sameName, workOf } from '@/domain/master'
import { DISCIPLINE, type Discipline } from '@/domain/project'
import { useResource } from '../../hooks/useResource'
import { useIsOwner } from '../../hooks/useAccount'
import { useServices } from '../../hooks/useServices'
import { buttonStyles } from '../../ui/buttonStyles'
import { EmptyState } from '../../ui/States'
import { SkillTags } from '../master/SkillTags'

function useEmployees() {
  const { master } = useServices()
  const { data, reload } = useResource('team-people', async () => (await master.list()).employees)
  // The link to add people opens a second tab, so the form behind it keeps its input. The list is read again on return.
  useEffect(() => {
    const onFocus = () => void reload()
    addEventListener('focus', onFocus)
    return () => removeEventListener('focus', onFocus)
  }, [reload])
  return data
}

/** Ticks employees from the master list. Those who take this type of project come first. */
export function TeamPicker({ team, discipline, onChange }: { team: string[]; discipline: Discipline; onChange: (team: string[]) => void }) {
  const people = useEmployees()
  const owner = useIsOwner()
  if (people?.length === 0) return <EmptyState title="No employees yet" action={owner && <Link to="/master?kind=employees" target="_blank" className={buttonStyles({ size: 'sm', variant: 'accent' })}>Add employee</Link>} />
  return (
    <ul aria-label="Team" className="max-h-96 overflow-y-auto">
      {people && byFit(people, discipline).map(({ record, used }) => (
        <li key={record.id}>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl px-2 py-2 text-sm hover:bg-raised">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-accent" checked={team.includes(record.name)} onChange={(e) => onChange(e.target.checked ? [...team, record.name] : team.filter((n) => n !== record.name))} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{record.name}</span>
              <span className="block text-xs text-muted">{[record.detail, workOf(record).disciplines.includes(discipline) && `handles ${DISCIPLINE[discipline].toLowerCase()}`, plural(used.length, 'project')].filter(Boolean).join(', ')}</span>
              <SkillTags work={workOf(record)} className="mt-1" />
            </span>
          </label>
        </li>
      ))}
    </ul>
  )
}

/** Who works on a project, with a warning when everyone's profile is filled and nobody takes its type of work. */
export function TeamList({ team, discipline }: { team: string[]; discipline: Discipline }) {
  const people = useEmployees()
  const owner = useIsOwner()
  if (team.length === 0) return <p className="text-sm text-muted">No one is on this project yet.</p>
  const members = team.map((name) => ({ name, record: people?.find((p) => sameName(p.record.name, name))?.record }))
  const covered = !people || members.some(({ record }) => record && workOf(record).disciplines.includes(discipline))
  const unknown = members.filter(({ record }) => !record || workOf(record).disciplines.length === 0).map((m) => m.name)
  return (
    <>
      <ul className="divide-y divide-line">
        {members.map(({ name, record }) => {
          const body = <><span className="block text-sm font-semibold">{name}</span>{record && <><span className="block text-xs text-muted">{record.detail}</span><SkillTags work={workOf(record)} className="mt-1" /></>}</>
          return (
          <li key={name}>
            {owner ? <Link to={`/master?kind=employees&q=${encodeURIComponent(name)}`} className="-mx-2 block rounded-xl px-2 py-2.5 hover:bg-raised">{body}</Link> : <div className="py-2.5">{body}</div>}
          </li>
          )
        })}
      </ul>
      {!covered && unknown.length > 0 && <p className="mt-2 text-xs text-muted">No project types recorded for {unknown.join(', ')} yet.{owner && ' Click a name to fill it in.'}</p>}
      {!covered && unknown.length === 0 && <p className="mt-3 flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-xs text-warning"><TriangleAlert aria-hidden className="size-4 shrink-0" />No team member is recorded as handling {DISCIPLINE[discipline].toLowerCase()}. Add someone who fits.</p>}
    </>
  )
}
