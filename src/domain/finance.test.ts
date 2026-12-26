import { describe, expect, it } from 'vitest'
import { seedFinance } from '@/infrastructure/local/financeSeed'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { seedProjects } from '@/infrastructure/local/projectSeed'
import { addPayment, contractProblem, contractSummary, draftContract, draftSchedule, financeAlerts, financeReport, invoiceStatus, issueInvoice, openOf, removeContract, saveContract, setContractStatus, termAmount, termState, voidInvoice, changeInvoice, type Contract, type Finance } from './finance'

const TODAY = '2026-06-30'
let n = 0
const contract = (patch: Partial<Contract> = {}): Contract => ({ id: 'c1', number: '', projectId: 'prj-dapur', title: 'Uji', discipline: 'plumbing', value: 100_000_001, tax: 0.11, signedAt: '2026-06-01', dueDays: 14, status: 'active', ...draftSchedule('plumbing', '2026-06-01', () => `x${n++}`), ...patch })
const empty: Finance = { contracts: [], invoices: [] }
const pay = (amount: number, date = TODAY) => ({ id: 'p', amount, date, method: 'Cash', note: '' })

describe('contracts and terms', () => {
  it('splits the value over the terms without losing a rupiah', () => {
    const c = contract()
    expect(c.terms.map((t) => termAmount(c, t.id)).reduce((a, b) => a + b)).toBe(c.value)
    expect(contractProblem({ ...c, terms: c.terms.slice(1) })).toBe('The terms add up to 70%. They must total 100%.')
  })

  it('numbers contracts per year', () => {
    const two = saveContract(saveContract(empty, contract()), contract({ id: 'c2' }))
    expect(saveContract(two, contract({ id: 'c3', signedAt: '2027-01-02' })).contracts.map((c) => c.number)).toEqual(['KTR-2027-001', 'KTR-2026-002', 'KTR-2026-001'])
  })

  it('bills a term once its milestone is done, and only once', () => {
    const c = contract()
    let f = saveContract(empty, c)
    f = issueInvoice(f, 'c1', c.terms[0]!.id, 'i1', TODAY)
    expect(f.invoices[0]).toMatchObject({ number: 'INV-2026-001', dueAt: '2026-07-14', amount: 30_000_000 })
    expect(() => issueInvoice(f, 'c1', c.terms[0]!.id, 'i2', TODAY)).toThrow('already has an invoice')
    expect(() => issueInvoice(f, 'c1', c.terms[1]!.id, 'i2', TODAY)).toThrow('Complete the milestone')
    const done = { ...f.contracts[0]!, milestones: c.milestones.map((m) => ({ ...m, doneAt: TODAY })) }
    f = saveContract(f, done)
    expect(termState(done, c.terms[1]!, f)).toBe('ready')
  })

  it('locks the money once billed and frees it when the invoice is void', () => {
    const c = contract()
    const billed = issueInvoice(saveContract(empty, c), 'c1', c.terms[0]!.id, 'i1', TODAY)
    const raised = { ...billed.contracts[0]!, value: 200_000_000 }
    expect(() => saveContract(billed, raised)).toThrow('are locked')
    expect(() => setContractStatus(billed, 'c1', 'cancelled')).toThrow('unpaid')
    const voided = changeInvoice(billed, 'i1', voidInvoice)
    expect(saveContract(voided, raised).contracts[0]!.value).toBe(200_000_000)
    expect(() => removeContract(voided, 'c1')).toThrow('invoice history')
  })
})

describe('payments', () => {
  const c = contract()
  const invoice = issueInvoice(saveContract(empty, c), 'c1', c.terms[0]!.id, 'i1', '2026-06-20').invoices[0]!
  it('follows the invoice from unpaid to paid', () => {
    const part = addPayment(invoice, pay(10_000_000), TODAY)
    expect([invoiceStatus(invoice, TODAY), invoiceStatus(part, TODAY), invoiceStatus(part, '2026-07-05'), invoiceStatus(addPayment(part, pay(openOf(part)), TODAY), '2026-07-05')]).toEqual(['unpaid', 'partial', 'overdue', 'paid'])
    expect(() => voidInvoice(part)).toThrow('already received a payment')
  })

  it('refuses more than the bill and dates in the future', () => {
    expect(() => addPayment(invoice, pay(30_000_001), TODAY)).toThrow('more than what is left')
    expect(() => addPayment(invoice, pay(1, '2026-07-01'), TODAY)).toThrow('after today')
  })
})

describe('income report', () => {
  const now = '2026-12-20T05:00:00.000Z'
  const projects = seedProjects(seedCatalog(), now)
  const finance = seedFinance(projects, now)
  const report = financeReport(finance, projects, { year: '2026', discipline: 'all' }, '2026-12-20')

  it('adds up the same total by month, discipline and client', () => {
    const total = (rows: { received: number }[]) => rows.reduce((s, r) => s + r.received, 0)
    expect(report.received).toBeGreaterThan(0)
    expect([total(report.months), total(report.byDiscipline), total(report.byClient)]).toEqual([report.received, report.received, report.received])
    expect(report.beforeTax).toBe(Math.round(report.received / 1.11))
    expect(report.received + report.open).toBe(report.billed)
  })

  it('counts several contracts for one client and filters by discipline', () => {
    expect(report.byClient.map((c) => [c.key, c.contracts])).toEqual([['PT Artha Digital', 2], ['Bima Santoso', 2]])
    const pipes = financeReport(finance, projects, { year: '2026', discipline: 'plumbing' }, '2026-12-20')
    expect(pipes.receipts).toHaveLength(1)
    expect(contractSummary(finance.contracts.find((c) => c.discipline === 'architecture')!, finance).status).toBe('done')
  })
})

describe('drafts and alerts', () => {
  const projects = seedProjects(seedCatalog(), `${TODAY}T08:00:00.000Z`)

  it('drafts a contract from the project, with terms that add up to 100%', () => {
    const project = { ...projects.find((p) => p.id === 'prj-dapur')!, discipline: 'electrical' as const }
    const draft = draftContract(project, TODAY, () => `d${n++}`)
    expect(draft.projectId).toBe('prj-dapur')
    expect(draft.discipline).toBe('electrical')
    expect(draft.terms.reduce((sum, t) => sum + t.percent, 0)).toBe(100)
    expect(contractProblem({ ...draft, value: 1_000_000 })).toBeNull()
  })

  it('lists an overdue invoice before a term that can be billed, and a claim before both', () => {
    const late = contract({ id: 'late', signedAt: '2026-05-01', milestones: [] })
    const fresh = contract({ id: 'fresh', milestones: [] })
    const issued = issueInvoice({ contracts: [late, fresh], invoices: [] }, 'late', late.terms[0]!.id, 'i1', '2026-05-01')
    const kinds = (f: Finance) => financeAlerts(f, projects, TODAY).map((a) => a.kind)
    expect(kinds(issued)).toEqual(['overdue', 'bill'])
    expect(kinds({ ...issued, invoices: issued.invoices.map((i) => ({ ...i, claim: { at: TODAY, note: '' } })) })).toEqual(['claim', 'bill'])
  })
})
