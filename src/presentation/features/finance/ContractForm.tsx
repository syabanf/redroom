import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { newId } from '@/lib/id'
import { isDay } from '@/lib/day'
import { rupiah } from '@/lib/format'
import { draftContract, draftSchedule, liveInvoices, termAmount, type Contract, type Finance, type Milestone, type Term } from '@/domain/finance'
import { DISCIPLINE, type Discipline, type Project } from '@/domain/project'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Input, Select } from '../../ui/Field'
import { Labeled, MoneyField, NumberField } from '../../ui/Labeled'

const AT_SIGNING = ''

export function ContractForm({ contract, finance, projects, onClose, onSaved }: { contract: Contract; finance: Finance; projects: readonly Project[]; onClose: () => void; onSaved: (contract: Contract) => void }) {
  const services = useServices()
  const act = useAction()
  const [draft, setDraft] = useState(contract)
  const isNew = !finance.contracts.some((c) => c.id === contract.id)
  const locked = liveInvoices(finance, contract.id).length > 0
  const set = (patch: Partial<Contract>) => setDraft((d) => ({ ...d, ...patch }))
  // Milestones and terms the user edited stay when another project is picked.
  const [scheduled, setScheduled] = useState(false)
  const reschedule = (patch: Partial<Pick<Contract, 'milestones' | 'terms'>>) => {
    setScheduled(true)
    set(patch)
  }
  const setMilestone = (id: string, patch: Partial<Milestone>) => reschedule({ milestones: draft.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)) })
  const setTerm = (id: string, patch: Partial<Term>) => reschedule({ terms: draft.terms.map((t) => (t.id === id ? { ...t, ...patch } : t)) })
  const day = isDay(draft.signedAt) ? draft.signedAt : contract.signedAt
  /** A new contract takes the project's title, value and schedule, except where the user already filled in something else. */
  const pickProject = (id: string) => {
    if (!isNew) return set({ projectId: id })
    const make = (projectId: string) => draftContract(projects.find((p) => p.id === projectId), day, () => newId('ktr'))
    const [was, next] = [make(draft.projectId), make(id)]
    const keep = <K extends 'title' | 'value' | 'tax' | 'dueDays'>(key: K) => (draft[key] === was[key] ? next[key] : draft[key])
    set({ projectId: id, title: keep('title'), value: keep('value'), tax: keep('tax'), dueDays: keep('dueDays'), ...(!scheduled && { discipline: next.discipline, milestones: next.milestones, terms: next.terms }) })
  }
  const total = draft.terms.reduce((sum, t) => sum + t.percent, 0)

  return (
    <Dialog variant="side" title={isNew ? 'New contract' : draft.number} description={locked ? 'An invoice exists, so the value and terms are locked.' : undefined} onClose={onClose}>
      <div className="space-y-5 overflow-y-auto p-1">
        <Labeled label="Project">
          <Select className="w-full" disabled={locked} value={draft.projectId} onChange={(e) => pickProject(e.target.value)} options={[{ value: '', label: 'Choose a project' }, ...projects.map((p) => ({ value: p.id, label: `${p.name}, ${p.client}` }))]} />
        </Labeled>
        <Labeled label="Contract title"><Input value={draft.title} onChange={(e) => set({ title: e.target.value })} /></Labeled>
        <Labeled label="Work" hint={isNew ? 'Milestones and terms follow this type of work.' : undefined}>
          <Select className="w-full" value={draft.discipline} onChange={(e) => {
            const discipline = e.target.value as Discipline
            set({ discipline, ...(isNew && draftSchedule(discipline, day, () => newId('m'))) })
          }} options={Object.entries(DISCIPLINE).map(([value, label]) => ({ value, label }))} />
        </Labeled>
        <fieldset disabled={locked} className="disabled:opacity-60">
          <MoneyField label="Contract value including VAT" value={draft.value} onChange={(value) => set({ value })} />
        </fieldset>
        <div className="grid grid-cols-3 gap-2">
          <Labeled label="Contract date"><Input type="date" className="px-2" value={draft.signedAt} onChange={(e) => set({ signedAt: e.target.value })} /></Labeled>
          <NumberField label="VAT" unit="%" min={0} max={50} value={draft.tax * 100} onCommit={(v) => set({ tax: v / 100 })} />
          <NumberField label="Payment due" unit="days" min={0} max={180} value={draft.dueDays} onCommit={(dueDays) => set({ dueDays: Math.round(dueDays) })} />
        </div>

        <section aria-label="Milestones" className="space-y-2">
          <h3 className="text-sm font-semibold">Milestones</h3>
          {draft.milestones.map((m) => (
            <div key={m.id} className="grid grid-cols-[minmax(0,1fr)_9.5rem_2.25rem] items-center gap-2">
              <Input aria-label="Milestone name" className="px-3" value={m.name} onChange={(e) => setMilestone(m.id, { name: e.target.value })} />
              <Input aria-label={`Target ${m.name}`} type="date" className="px-2" value={m.due} onChange={(e) => setMilestone(m.id, { due: e.target.value })} />
              <Button size="icon-sm" variant="ghost" aria-label={`Delete milestone ${m.name}`} disabled={draft.terms.some((t) => t.milestoneId === m.id)} title={draft.terms.some((t) => t.milestoneId === m.id) ? 'A payment term depends on it. Change that term first.' : undefined} onClick={() => reschedule({ milestones: draft.milestones.filter((o) => o.id !== m.id) })}><X aria-hidden className="size-4" /></Button>
            </div>
          ))}
          <Button size="sm" onClick={() => reschedule({ milestones: [...draft.milestones, { id: newId('m'), name: '', due: draft.signedAt, doneAt: null }] })}><Plus aria-hidden className="size-3.5" />Milestones</Button>
        </section>

        <fieldset disabled={locked} aria-label="Payment terms" className="space-y-2 disabled:opacity-60">
          <h3 className="flex justify-between text-sm font-semibold"><span>Payment terms</span><span className={total === 100 ? 'text-success' : 'text-danger'}>{total}%</span></h3>
          {draft.terms.map((t) => (
            <div key={t.id} className="space-y-2 rounded-2xl bg-raised p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_2.25rem] items-end gap-2">
                <Input aria-label="Term name" className="px-3" value={t.name} onChange={(e) => setTerm(t.id, { name: e.target.value })} />
                <NumberField label="Share" unit="%" min={0} max={100} value={t.percent} onCommit={(percent) => setTerm(t.id, { percent })} />
                <Button size="icon-sm" variant="ghost" aria-label={`Delete ${t.name}`} onClick={() => reschedule({ terms: draft.terms.filter((o) => o.id !== t.id) })}><X aria-hidden className="size-4" /></Button>
              </div>
              <Select className="w-full" aria-label={`Invoiced after, ${t.name}`} value={t.milestoneId ?? AT_SIGNING} onChange={(e) => setTerm(t.id, { milestoneId: e.target.value || null })} options={[{ value: AT_SIGNING, label: 'When the contract is signed' }, ...draft.milestones.map((m) => ({ value: m.id, label: `After ${m.name || 'unnamed milestone'}` }))]} />
              <p className="text-xs text-muted tabular">{rupiah(termAmount(draft, t.id))}</p>
            </div>
          ))}
          <Button size="sm" onClick={() => reschedule({ terms: [...draft.terms, { id: newId('t'), name: `Term ${draft.terms.length + 1}`, percent: Math.max(0, 100 - total), milestoneId: null }] })}><Plus aria-hidden className="size-3.5" />Term</Button>
        </fieldset>

        <Button variant="accent" singleFlight className="w-full" onClick={async () => {
          if (await act(() => services.finance.saveContract(draft), `${draft.title} saved`)) onSaved(draft)
        }}>Save contract</Button>
      </div>
    </Dialog>
  )
}
