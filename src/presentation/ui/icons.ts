import { Ban, CircleAlert, CircleCheck, CircleDashed, CirclePlay, Clock, Droplets, FileText, Landmark, LayoutGrid, PencilRuler, PieChart, RotateCcw, Sofa, Zap, type LucideIcon } from 'lucide-react'
import type { ContractStatus, InvoiceStatus } from '@/domain/finance'
import type { Discipline, Stage } from '@/domain/project'

interface Mark {
  icon: LucideIcon
  tone: string
}

export const ALL_ICON = LayoutGrid
export const DISCIPLINE_ICON: Record<Discipline, LucideIcon> = { interior: Sofa, architecture: Landmark, plumbing: Droplets, electrical: Zap }
export const ACTIVE_MARK: Mark = { icon: CirclePlay, tone: 'text-info' }
export const STAGE_MARK: Record<Stage, Mark> = {
  brief: { icon: FileText, tone: 'text-muted' },
  design: { icon: PencilRuler, tone: 'text-info' },
  review: { icon: Clock, tone: 'text-warning' },
  revise: { icon: RotateCcw, tone: 'text-danger' },
  approved: { icon: CircleCheck, tone: 'text-success' },
}
export const CONTRACT_MARK: Record<ContractStatus | 'done', Mark> = {
  draft: { icon: FileText, tone: 'text-muted' },
  active: ACTIVE_MARK,
  done: { icon: CircleCheck, tone: 'text-success' },
  cancelled: { icon: Ban, tone: 'text-muted' },
}
export const INVOICE_MARK: Record<InvoiceStatus, Mark> = {
  unpaid: { icon: CircleDashed, tone: 'text-info' },
  partial: { icon: PieChart, tone: 'text-warning' },
  overdue: { icon: CircleAlert, tone: 'text-danger' },
  paid: { icon: CircleCheck, tone: 'text-success' },
  void: { icon: Ban, tone: 'text-muted' },
}
