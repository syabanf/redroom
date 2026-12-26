import { cn } from '@/lib/cn'
import type { WorkProfile } from '@/domain/master'
import { Tag } from '../../ui/Badge'

/** The skills of one employee, and whether they are away. */
export function SkillTags({ work, className }: { work: WorkProfile; className?: string }) {
  if (work.skills.length === 0 && !work.onLeave) return null
  return (
    <span className={cn('flex flex-wrap gap-1', className)}>
      {work.onLeave && <Tag tone="warning">On leave</Tag>}
      {work.skills.map((skill) => <Tag key={skill} tone="neutral">{skill}</Tag>)}
    </span>
  )
}
