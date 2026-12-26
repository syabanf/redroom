import { CONTRACT_LABEL, INVOICE_LABEL, type ContractStatus, type InvoiceStatus } from '@/domain/finance'
import { Tag, type Tone } from '../../ui/Badge'

const CONTRACT_TONE: Record<ContractStatus | 'done', Tone> = { draft: 'neutral', active: 'info', done: 'success', cancelled: 'danger' }
const INVOICE_TONE: Record<InvoiceStatus, Tone> = { unpaid: 'info', partial: 'warning', overdue: 'danger', paid: 'success', void: 'neutral' }

export const ContractTag = ({ status }: { status: ContractStatus | 'done' }) => <Tag tone={CONTRACT_TONE[status]}>{CONTRACT_LABEL[status]}</Tag>
export const InvoiceTag = ({ status }: { status: InvoiceStatus }) => <Tag tone={INVOICE_TONE[status]}>{INVOICE_LABEL[status]}</Tag>
