import { FolderOpen, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { date, rupiah, plural } from '@/lib/format'
import { DISCIPLINE, disciplineOf, STAGE_LABEL, STAGES, type Stage } from '@/domain/project'
import { BudgetMeter } from '../../ui/BudgetMeter'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Input } from '../../ui/Field'
import { DisciplineFilter } from '../../ui/DisciplineFilter'
import { FilterChips } from '../../ui/FilterChips'
import { ACTIVE_MARK, ALL_ICON, STAGE_MARK } from '../../ui/icons'
import { PageHeader } from '../../ui/PageHeader'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { StageTag } from './StageTag'
import { usePortfolio } from './usePortfolio'

type Filter = Stage | 'all' | 'active'
const matches = (filter: Filter, stage: Stage) => filter === 'all' || (filter === 'active' ? stage !== 'brief' && stage !== 'approved' : stage === filter)

export function ProjectsPage() {
  const { data, error, reload } = usePortfolio()
  const [params, setParams] = useSearchParams()
  const filter = (params.get('stage') ?? 'all') as Filter
  const query = params.get('q') ?? ''
  const set = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value)
      else p.delete(key)
      return p
    }, { replace: true })

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <CardSkeleton lines={6} />
  const discipline = params.get('discipline') ?? ''
  const searched = data.filter(({ project }) => `${project.name} ${project.client} ${project.code} ${project.location}`.toLowerCase().includes(query.trim().toLowerCase()))
  const found = searched.filter(({ project }) => !discipline || disciplineOf(project) === discipline)
  const rows = found.filter((r) => matches(filter, r.stage))
  const options = [
    { value: 'all' as const, label: 'All stages', icon: ALL_ICON },
    { value: 'active' as const, label: 'Active', ...ACTIVE_MARK },
    ...STAGES.map((value) => ({ value, label: STAGE_LABEL[value], ...STAGE_MARK[value] })),
  ].map((o) => ({ ...o, count: found.filter((r) => matches(o.value, r.stage)).length }))

  return (
    <>
      <PageHeader icon={<FolderOpen className="size-6" />} kicker={plural(data.length, 'project')} title="Projects" />
      <Card>
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <DisciplineFilter value={discipline} onChange={(v) => set('discipline', v)} counts={searched.map(({ project }) => disciplineOf(project))} />
          <Input className="w-full lg:ml-auto lg:w-72" aria-label="Search projects" placeholder="Search name, client, location" icon={<Search aria-hidden className="size-4" />} value={query} onChange={(e) => set('q', e.target.value)} />
          <FilterChips look="line" label="Stage" options={options} value={filter} onChange={(v) => set('stage', v === 'all' ? '' : v)} />
        </div>
        {rows.length === 0 ? (
          data.length === 0 ? (
            <EmptyState title="No projects yet" action={<Link to="/projects/new" className={buttonStyles({ variant: 'accent' })}>Create project</Link>}>Fill in the client brief first, then upload the plan.</EmptyState>
          ) : (
            <EmptyState title="No matching projects" action={<Button onClick={() => setParams({}, { replace: true })}>Clear filters</Button>} />
          )
        ) : (
          <ul className="divide-y divide-line">
            {rows.map(({ project, estimate, stage }) => (
              <li key={project.id} data-motion="row">
                <Link to={`/projects/${project.id}`} className="-mx-2 grid items-center gap-x-6 gap-y-2 rounded-2xl px-2 py-4 hover:bg-raised md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_14rem]">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">{project.name} <StageTag stage={stage} /></span>
                    <span className="mt-0.5 block truncate text-xs text-muted">{[project.code, project.client, project.location].filter(Boolean).join(', ')}</span>
                  </span>
                  <span className="text-sm">
                    <span className="block font-semibold tabular">{estimate.total > 0 ? rupiah(estimate.total) : 'No estimate yet'}</span>
                    <span className="block text-xs text-muted">{DISCIPLINE[disciplineOf(project)]}, {project.type}, edited {date(project.updatedAt)}</span>
                  </span>
                  <BudgetMeter total={estimate.total} target={project.targetBudget} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
