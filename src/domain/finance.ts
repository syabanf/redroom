import { addDays, isDay } from '@/lib/day'
import { approvedRevision, DISCIPLINE, disciplineOf, type Discipline, type Project } from './project'

export interface Milestone {
  id: string
  name: string
  due: string
  doneAt: string | null
}

/** One slice of the contract value. It falls due with its milestone, or at signing when it has none. */
export interface Term {
  id: string
  name: string
  percent: number
  milestoneId: string | null
}

export type ContractStatus = 'draft' | 'active' | 'cancelled'

/** Belongs to a project, and through it to a client. A client can hold any number of them. */
export interface Contract {
  id: string
  number: string
  projectId: string
  title: string
  discipline: Discipline
  /** Tax included. */
  value: number
  tax: number
  signedAt: string
  /** Days a client has to pay an invoice. */
  dueDays: number
  status: ContractStatus
  milestones: Milestone[]
  terms: Term[]
}

export interface Payment {
  id: string
  date: string
  amount: number
  method: string
  note: string
}

export interface Invoice {
  id: string
  number: string
  contractId: string
  termId: string
  /** Tax included. */
  amount: number
  issuedAt: string
  dueAt: string
  payments: Payment[]
  /** The client says it has paid. The studio still has to find the money and record it. */
  claim: { at: string; note: string } | null
  void: boolean
}

export interface Finance {
  contracts: Contract[]
  invoices: Invoice[]
}

export type InvoiceStatus = 'unpaid' | 'partial' | 'overdue' | 'paid' | 'void'

export const CONTRACT_LABEL: Record<ContractStatus | 'done', string> = { draft: 'Draft', active: 'Active', done: 'Done', cancelled: 'Cancelled' }
export const INVOICE_LABEL: Record<InvoiceStatus, string> = { unpaid: 'Unpaid', partial: 'Partly paid', overdue: 'Overdue', paid: 'Paid', void: 'Cancelled' }

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

export const paidOf = (invoice: Invoice) => sum(invoice.payments.map((p) => p.amount))
export const openOf = (invoice: Invoice) => (invoice.void ? 0 : invoice.amount - paidOf(invoice))

export function invoiceStatus(invoice: Invoice, today: string): InvoiceStatus {
  if (invoice.void) return 'void'
  if (openOf(invoice) <= 0) return 'paid'
  if (invoice.dueAt < today) return 'overdue'
  return invoice.payments.length ? 'partial' : 'unpaid'
}

/** Whole rupiah per term. The last term absorbs the rounding, so the terms add up to the contract. */
export function termAmount(contract: Contract, termId: string): number {
  const at = contract.terms.findIndex((t) => t.id === termId)
  const amounts = contract.terms.map((t) => Math.round((contract.value * t.percent) / 100))
  return at === contract.terms.length - 1 ? contract.value - sum(amounts.slice(0, -1)) : amounts[at]!
}

export const liveInvoices = (finance: Finance, contractId: string) => finance.invoices.filter((i) => i.contractId === contractId && !i.void)

export type TermState = 'waiting' | 'ready' | 'invoiced'
/** Where a term stands: waiting for its milestone, ready to bill, or billed. */
export function termState(contract: Contract, term: Term, finance: Finance): TermState {
  if (liveInvoices(finance, contract.id).some((i) => i.termId === term.id)) return 'invoiced'
  if (contract.status !== 'active') return 'waiting'
  return !term.milestoneId || contract.milestones.find((m) => m.id === term.milestoneId)?.doneAt ? 'ready' : 'waiting'
}

export function contractSummary(contract: Contract, finance: Finance) {
  const invoices = liveInvoices(finance, contract.id)
  const invoiced = sum(invoices.map((i) => i.amount))
  const paid = sum(invoices.map(paidOf))
  const done = contract.milestones.filter((m) => m.doneAt).length
  const finished = contract.status === 'active' && paid >= contract.value && done === contract.milestones.length
  return { invoiced, paid, open: invoiced - paid, unbilled: contract.value - invoiced, done, status: finished ? ('done' as const) : contract.status }
}

export function contractProblem(contract: Contract): string | null {
  if (!contract.projectId) return 'Choose the project.'
  if (!contract.title.trim()) return 'Enter the contract title.'
  if (!(contract.value > 0)) return 'Enter a contract value above zero.'
  if (!(contract.tax >= 0 && contract.tax <= 0.5)) return 'VAT must be 0 to 50%.'
  if (!isDay(contract.signedAt)) return 'Enter the contract date.'
  if (contract.milestones.some((m) => !m.name.trim() || !isDay(m.due))) return 'Enter a name and target date for every milestone.'
  if (contract.terms.length === 0) return 'Add at least one payment term.'
  if (contract.terms.some((t) => !t.name.trim() || !(t.percent > 0))) return 'Enter a name and percentage for every payment term.'
  const orphan = contract.terms.find((t) => t.milestoneId && !contract.milestones.some((m) => m.id === t.milestoneId))
  if (orphan) return `${orphan.name} waits for a milestone that was deleted. Choose another milestone for that term.`
  const total = sum(contract.terms.map((t) => t.percent))
  if (Math.abs(total - 100) > 0.001) return `The terms add up to ${total}%. They must total 100%.`
  return null
}

const nextNumber = (prefix: string, day: string, taken: readonly string[]) => {
  const start = `${prefix}-${day.slice(0, 4)}-`
  const last = Math.max(0, ...taken.filter((n) => n.startsWith(start)).map((n) => Number(n.slice(start.length)) || 0))
  return start + String(last + 1).padStart(3, '0')
}

/** Adds or replaces a contract. Once a term is billed, the money side is fixed and only milestones can move. */
export function saveContract(finance: Finance, draft: Contract): Finance {
  const problem = contractProblem(draft)
  if (problem) throw new Error(problem)
  const contract = { ...draft, title: draft.title.trim() }
  const old = finance.contracts.find((c) => c.id === contract.id)
  if (!old) return { ...finance, contracts: [{ ...contract, number: nextNumber('KTR', contract.signedAt, finance.contracts.map((c) => c.number)) }, ...finance.contracts] }
  const money = (c: Contract) => JSON.stringify([c.value, c.tax, c.projectId, c.terms.map((t) => [t.id, t.percent])])
  if (money(old) !== money(contract) && liveInvoices(finance, contract.id).length) throw new Error('Value, project and terms are locked because an invoice exists. Cancel the invoice first.')
  return { ...finance, contracts: finance.contracts.map((c) => (c.id === contract.id ? contract : c)) }
}

const mustContract = (finance: Finance, id: string) => {
  const contract = finance.contracts.find((c) => c.id === id)
  if (!contract) throw new Error('Contract not found. It may have been deleted.')
  return contract
}

export function issueInvoice(finance: Finance, contractId: string, termId: string, id: string, today: string): Finance {
  const contract = mustContract(finance, contractId)
  const term = contract.terms.find((t) => t.id === termId)
  if (!term) throw new Error('Payment term not found.')
  if (contract.status !== 'active') throw new Error('Activate the contract first.')
  const state = termState(contract, term, finance)
  if (state === 'invoiced') throw new Error(`${term.name} already has an invoice.`)
  if (state === 'waiting') throw new Error(`Complete the milestone for ${term.name} first.`)
  const invoice: Invoice = { id, number: nextNumber('INV', today, finance.invoices.map((i) => i.number)), contractId, termId, amount: termAmount(contract, termId), issuedAt: today, dueAt: addDays(today, contract.dueDays), payments: [], claim: null, void: false }
  return { ...finance, invoices: [invoice, ...finance.invoices] }
}

export function changeInvoice(finance: Finance, id: string, change: (invoice: Invoice) => Invoice): Finance {
  if (!finance.invoices.some((i) => i.id === id)) throw new Error('Invoice not found.')
  return { ...finance, invoices: finance.invoices.map((i) => (i.id === id ? change(i) : i)) }
}

export function addPayment(invoice: Invoice, payment: Payment, today: string): Invoice {
  if (invoice.void) throw new Error('This invoice was cancelled.')
  if (!(payment.amount > 0)) throw new Error('Enter a payment amount above zero.')
  if (payment.amount > openOf(invoice)) throw new Error('The amount is more than what is left to pay.')
  if (!isDay(payment.date) || payment.date > today) throw new Error('The payment date can’t be after today.')
  return { ...invoice, claim: null, payments: [...invoice.payments, payment].sort((a, b) => a.date.localeCompare(b.date)) }
}

export function voidInvoice(invoice: Invoice): Invoice {
  if (invoice.payments.length) throw new Error('This invoice already received a payment. Delete the payment first.')
  return { ...invoice, void: true, claim: null }
}

/** Takes a wrongly entered payment out again. A cancelled contract has to stay settled. */
export function removePayment(finance: Finance, invoiceId: string, paymentId: string): Finance {
  const invoice = finance.invoices.find((i) => i.id === invoiceId)
  if (invoice && mustContract(finance, invoice.contractId).status !== 'active') throw new Error('The contract is not active. Activate it again before you delete a payment.')
  return changeInvoice(finance, invoiceId, (i) => ({ ...i, payments: i.payments.filter((p) => p.id !== paymentId) }))
}

export function setContractStatus(finance: Finance, id: string, status: ContractStatus): Finance {
  mustContract(finance, id)
  if (status !== 'active' && liveInvoices(finance, id).some((i) => openOf(i) > 0)) throw new Error('Some invoices are unpaid. Cancel or settle them first.')
  return { ...finance, contracts: finance.contracts.map((c) => (c.id === id ? { ...c, status } : c)) }
}

export function removeContract(finance: Finance, id: string): Finance {
  if (finance.invoices.some((i) => i.contractId === id)) throw new Error('This contract has an invoice history. Cancel the contract instead of deleting it.')
  return { ...finance, contracts: finance.contracts.filter((c) => c.id !== id) }
}

const STAGES: Record<Discipline, [name: string, days: number][]> = {
  interior: [['Design approved', 14], ['Furniture production finished', 45], ['Installation finished', 60], ['Handover', 67]],
  architecture: [['Concept approved', 21], ['Design development drawings', 45], ['Working drawings and building permit (PBG)', 75], ['Document handover', 85]],
  plumbing: [['Pipe layout approved', 7], ['Pipes buried and pressure tested', 21], ['Sanitary ware installed', 35], ['Handover', 40]],
  electrical: [['Lamp and outlet layout approved', 7], ['Cables and panel installed', 21], ['Fittings installed and load tested', 35], ['Handover', 40]],
}

/** Usual milestones of the discipline and four terms: 30% at signing, the rest with the work. */
export function draftSchedule(discipline: Discipline, signedAt: string, newId: () => string): Pick<Contract, 'milestones' | 'terms'> {
  const milestones = STAGES[discipline].map(([name, days]): Milestone => ({ id: newId(), name, due: addDays(signedAt, days), doneAt: null }))
  const terms = ([['Down payment', 30, null], ['Term 2', 40, 1], ['Term 3', 25, 2], ['Final payment', 5, 3]] as const).map(([name, percent, at]): Term => ({ id: newId(), name, percent, milestoneId: at === null ? null : milestones[at]!.id }))
  return { milestones, terms }
}

/** A contract for the project's own discipline, valued at the revision the client approved. */
export function draftContract(project: Project | undefined, today: string, newId: () => string): Contract {
  const discipline = project ? disciplineOf(project) : 'interior'
  const agreed = project && approvedRevision(project)?.estimate
  return {
    id: newId(), number: '', projectId: project?.id ?? '', title: project ? `${DISCIPLINE[discipline]} ${project.name}` : '', discipline,
    value: agreed?.total ?? 0,
    // The agreed price holds the tax rate of its own day, even when the project has a new one.
    tax: agreed?.subtotal ? Math.round((agreed.tax / agreed.subtotal) * 1e4) / 1e4 : (project?.rates.tax ?? 0.11),
    signedAt: today, dueDays: 14, status: 'active',
    ...draftSchedule(discipline, today, newId),
  }
}

export interface Alert {
  kind: 'claim' | 'overdue' | 'bill' | 'late'
  title: string
  hint: string
  contractId: string
  invoiceId?: string
  amount: number
}

/** Money and schedule work waiting for the studio, most urgent first. */
export function financeAlerts(finance: Finance, projects: readonly Project[], today: string): Alert[] {
  const order: Alert['kind'][] = ['claim', 'overdue', 'bill', 'late']
  return finance.contracts.flatMap((contract): Alert[] => {
    const client = projects.find((p) => p.id === contract.projectId)?.client ?? ''
    const base = { contractId: contract.id }
    return [
      ...liveInvoices(finance, contract.id).flatMap((i): Alert[] => {
        const status = invoiceStatus(i, today)
        if (status === 'paid') return []
        if (i.claim) return [{ ...base, kind: 'claim', title: `Check payment of ${i.number}`, hint: `${client} reported a payment`, invoiceId: i.id, amount: openOf(i) }]
        return status === 'overdue' ? [{ ...base, kind: 'overdue', title: `${i.number} is overdue`, hint: client, invoiceId: i.id, amount: openOf(i) }] : []
      }),
      ...contract.terms.filter((t) => termState(contract, t, finance) === 'ready').map((t): Alert => ({ ...base, kind: 'bill', title: `Invoice ${t.name}`, hint: `${contract.title}, ${client}`, amount: termAmount(contract, t.id) })),
      ...(contract.status === 'active' ? contract.milestones.filter((m) => !m.doneAt && m.due < today) : []).map((m): Alert => ({ ...base, kind: 'late', title: `${m.name} is late`, hint: `${contract.title}, ${client}`, amount: 0 })),
    ]
  }).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.amount - a.amount)
}

export interface Receipt {
  payment: Payment
  invoice: Invoice
  contract: Contract
  project: Project
}

export interface ReportFilter {
  year: string
  discipline: Discipline | 'all'
}

/** Income of one year. Money counts on the day it arrives; what is still owed is counted as of today. */
export function financeReport(finance: Finance, projects: readonly Project[], { year, discipline }: ReportFilter, today: string) {
  const scope = finance.contracts.flatMap((contract) => {
    const project = projects.find((p) => p.id === contract.projectId)
    return project && (discipline === 'all' || contract.discipline === discipline) ? [{ contract, project, invoices: liveInvoices(finance, contract.id) }] : []
  })
  const receipts = scope
    .flatMap(({ contract, project, invoices }) => invoices.flatMap((invoice) => invoice.payments.map((payment): Receipt => ({ payment, invoice, contract, project }))))
    .filter((r) => r.payment.date.startsWith(year))
    .sort((a, b) => b.payment.date.localeCompare(a.payment.date))
  const billed = scope.flatMap((s) => s.invoices).filter((i) => i.issuedAt.startsWith(year))
  const open = scope.flatMap((s) => s.invoices).filter((i) => openOf(i) > 0)
  const received = (list: readonly Receipt[]) => sum(list.map((r) => r.payment.amount))
  const group = (keyOf: (contract: Contract, project: Project) => string) =>
    [...new Set(scope.map((s) => keyOf(s.contract, s.project)))].map((key) => {
      const mine = scope.filter((s) => keyOf(s.contract, s.project) === key)
      return {
        key,
        contracts: mine.length,
        value: sum(mine.filter((s) => s.contract.status === 'active').map((s) => s.contract.value)),
        received: received(receipts.filter((r) => keyOf(r.contract, r.project) === key)),
        open: sum(mine.flatMap((s) => s.invoices).map(openOf)),
      }
    }).sort((a, b) => b.received - a.received || b.value - a.value)
  return {
    receipts,
    received: received(receipts),
    beforeTax: Math.round(sum(receipts.map((r) => r.payment.amount / (1 + r.contract.tax)))),
    billed: sum(billed.map((i) => i.amount)),
    open: sum(open.map(openOf)),
    overdue: sum(open.filter((i) => i.dueAt < today).map(openOf)),
    unbilled: sum(scope.filter((s) => s.contract.status === 'active').map((s) => s.contract.value - sum(s.invoices.map((i) => i.amount)))),
    months: Array.from({ length: 12 }, (_, i) => {
      const month = `${year}-${String(i + 1).padStart(2, '0')}`
      return { month, received: received(receipts.filter((r) => r.payment.date.startsWith(month))), billed: sum(billed.filter((b) => b.issuedAt.startsWith(month)).map((b) => b.amount)) }
    }),
    byDiscipline: group((c) => DISCIPLINE[c.discipline]),
    byClient: group((_, p) => p.client.trim()),
  }
}
