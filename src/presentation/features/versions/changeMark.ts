import { CircleMinus, CirclePlus, PencilLine, type LucideIcon } from 'lucide-react'
import type { ChangeKind } from '@/domain/designDiff'

export const CHANGE_MARK: Record<ChangeKind, { label: string; icon: LucideIcon; tone: string }> = {
  added: { label: 'Added', icon: CirclePlus, tone: 'text-series-5' },
  changed: { label: 'Changed', icon: PencilLine, tone: 'text-warning' },
  removed: { label: 'Deleted', icon: CircleMinus, tone: 'text-danger' },
}
export const CHANGE_KINDS = Object.keys(CHANGE_MARK) as ChangeKind[]
