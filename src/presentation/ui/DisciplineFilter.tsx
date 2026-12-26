import { DISCIPLINE, type Discipline } from '@/domain/project'
import { FilterChips } from './FilterChips'
import { ALL_ICON, DISCIPLINE_ICON } from './icons'

/** Picks one type of work. An empty value means all of them. */
export function DisciplineFilter({ value, onChange, counts, total = counts?.length, look }: {
  value: string
  onChange: (value: string) => void
  counts?: readonly Discipline[]
  /** One person can take several types, so the total may be smaller than the sum. */
  total?: number
  look?: 'pill' | 'line'
}) {
  return (
    <FilterChips look={look} label="Work type" value={value} onChange={onChange} options={[
      { value: '', label: 'All types', icon: ALL_ICON, count: total },
      ...(Object.keys(DISCIPLINE) as Discipline[]).map((d) => ({ value: d as string, label: DISCIPLINE[d], icon: DISCIPLINE_ICON[d], count: counts?.filter((c) => c === d).length })),
    ]} />
  )
}
