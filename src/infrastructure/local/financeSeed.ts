import { addDays, dayOf } from '@/lib/day'
import { addPayment, changeInvoice, draftSchedule, issueInvoice, saveContract, type Finance } from '@/domain/finance'
import type { Discipline, Project } from '@/domain/project'

interface Sample {
  projectId: string
  title: string
  discipline: Discipline
  value: number
  /** Days since signing. */
  age: number
  milestonesDone: number
  /** Per billed term: days since the invoice, share paid, and days between invoice and payment. */
  billed: [ago: number, paid: number, wait: number][]
}

const SAMPLES: Sample[] = [
  { projectId: 'prj-kantor', title: 'Office architecture drawings', discipline: 'architecture', value: 88_800_000, age: 170, milestonesDone: 4, billed: [[168, 1, 5], [120, 1, 9], [88, 1, 12], [80, 1, 6]] },
  { projectId: 'prj-kantor', title: 'Office electrical and data installation', discipline: 'electrical', value: 64_500_000, age: 48, milestonesDone: 2, billed: [[47, 1, 4], [24, 0.5, 8]] },
  { projectId: 'prj-dapur', title: 'Kitchen water and waste pipes', discipline: 'plumbing', value: 27_750_000, age: 30, milestonesDone: 1, billed: [[28, 1, 3]] },
  { projectId: 'prj-dapur', title: 'Kitchen interior', discipline: 'interior', value: 69_500_000, age: 6, milestonesDone: 1, billed: [[5, 0, 0]] },
]

/** Sample contracts for whichever sample projects are still in this browser. */
export function seedFinance(projects: readonly Project[], now: string): Finance {
  const today = dayOf(now)
  let finance: Finance = { contracts: [], invoices: [] }
  SAMPLES.forEach((s, n) => {
    if (!projects.some((p) => p.id === s.projectId)) return
    const id = `ktr-${n}`
    const signedAt = addDays(today, -s.age)
    let made = 0
    const { milestones, terms } = draftSchedule(s.discipline, signedAt, () => `${id}-${made++}`)
    finance = saveContract(finance, {
      id, number: '', projectId: s.projectId, title: s.title, discipline: s.discipline, value: s.value, tax: 0.11, signedAt, dueDays: 14, status: 'active', terms,
      milestones: milestones.map((m, i) => (i < s.milestonesDone ? { ...m, doneAt: m.due < today ? m.due : today } : m)),
    })
    s.billed.forEach(([ago, paid, wait], i) => {
      const day = addDays(today, -ago)
      const invoiceId = `${id}-inv${i}`
      finance = issueInvoice(finance, id, terms[i]!.id, invoiceId, day)
      if (paid) finance = changeInvoice(finance, invoiceId, (inv) => addPayment(inv, { id: `${invoiceId}-p`, date: addDays(day, wait), amount: Math.round(inv.amount * paid), method: 'Bank transfer', note: '' }, today))
    })
  })
  return finance
}
