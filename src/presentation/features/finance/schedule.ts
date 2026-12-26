import { date } from '@/lib/format'
import type { Contract } from '@/domain/finance'
import type { Step } from '../../ui/Steps'

/** Milestones as lifecycle steps. An unfinished one past its date is late. */
export function milestoneSteps(contract: Contract, today: string): Step[] {
  const next = contract.milestones.find((m) => !m.doneAt)
  return contract.milestones.map((m) => ({
    id: m.id,
    label: m.name,
    hint: m.doneAt ? `Done ${date(m.doneAt)}` : `Target ${date(m.due)}`,
    state: m.doneAt ? 'done' : m.due < today ? 'late' : m === next ? 'current' : 'upcoming',
  }))
}
