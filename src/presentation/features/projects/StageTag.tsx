import { REVISION_LABEL, STAGE_LABEL, type RevisionStatus, type Stage } from '@/domain/project'
import { Tag, type Tone } from '../../ui/Badge'

const TONE: Record<Stage, Tone> = { brief: 'neutral', design: 'info', review: 'warning', revise: 'danger', approved: 'success' }

export const StageTag = ({ stage }: { stage: Stage }) => <Tag tone={TONE[stage]}>{STAGE_LABEL[stage]}</Tag>

const REVISION_TONE: Record<RevisionStatus, Tone> = { saved: 'neutral', sent: 'warning', approved: 'success', changes: 'danger' }

export const RevisionTag = ({ status }: { status: RevisionStatus }) => <Tag tone={REVISION_TONE[status]}>{REVISION_LABEL[status]}</Tag>
