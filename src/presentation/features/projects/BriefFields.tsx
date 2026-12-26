import type { ListKind } from '@/domain/lists'
import { DISCIPLINE, disciplineOf, type Brief, type Discipline } from '@/domain/project'
import { cn } from '@/lib/cn'
import { DISCIPLINE_ICON } from '../../ui/icons'
import { Input, Select } from '../../ui/Field'
import { Labeled, MoneyField, TextArea } from '../../ui/Labeled'
import { NameInput } from '../master/NameInput'
import { useListNames } from '../master/useListNames'

interface Props {
  brief: Brief
  onChange: (patch: Partial<Brief>) => void
}

function ListSelect({ kind, value, onChange }: { kind: ListKind; value: string; onChange: (value: string) => void }) {
  const names = useListNames(kind)
  // The stored value shows at once, before the list has loaded.
  const options = [...new Set([...names, value])].filter(Boolean).map((name) => ({ value: name, label: name }))
  return <Select className="w-full" options={options} value={value} onChange={(e) => onChange(e.target.value)} />
}

const WORK: Record<Discipline, string> = {
  interior: 'Materials, furniture, custom cabinets and the estimate',
  architecture: 'Dimensioned plans, walls, openings and working drawings',
  plumbing: 'Cold water, hot water and waste pipes',
  electrical: 'Lamps, outlets, breaker circuits and PLN supply',
}

export function DisciplineField({ brief, onChange }: Props) {
  const chosen = disciplineOf(brief)
  return (
    <fieldset className="grid gap-2 @md:grid-cols-2">
      <legend className="mb-1.5 text-xs font-semibold text-body">Project type</legend>
      {(Object.keys(DISCIPLINE) as Discipline[]).map((d) => {
        const Icon = DISCIPLINE_ICON[d]
        return (
        <label key={d} className={cn('cursor-pointer rounded-2xl p-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent', chosen === d ? 'bg-invert text-on-invert' : 'bg-raised hover:bg-control')}>
          <input type="radio" name="discipline" className="sr-only" checked={chosen === d} onChange={() => onChange({ discipline: d })} />
          <Icon aria-hidden className="mb-2 size-5" />
          <span className="block text-sm font-semibold">{DISCIPLINE[d]}</span>
          <span className="block text-xs opacity-70">{WORK[d]}</span>
        </label>
        )
      })}
    </fieldset>
  )
}

export function ClientFields({ brief, onChange }: Props) {
  return (
    <div className="grid gap-4 @lg:grid-cols-2">
      <Labeled label="Project name"><Input required value={brief.name} placeholder="Senopati Apartment 12A" onChange={(e) => onChange({ name: e.target.value })} /></Labeled>
      <NameInput kind="clients" value={brief.client} placeholder="Choose or type a new name" onChange={(client) => onChange({ client })} />
      <Labeled label="Location" className="@lg:col-span-2"><Input value={brief.location} placeholder="District, city" onChange={(e) => onChange({ location: e.target.value })} /></Labeled>
    </div>
  )
}

export function NeedsFields({ brief, onChange }: Props) {
  return (
    <div className="grid gap-4 @lg:grid-cols-2">
      <Labeled label="Property type"><ListSelect kind="propertyTypes" value={brief.type} onChange={(type) => onChange({ type })} /></Labeled>
      <Labeled label="Style"><ListSelect kind="styles" value={brief.style} onChange={(style) => onChange({ style })} /></Labeled>
      <Labeled label="Room needs" className="@lg:col-span-2"><TextArea value={brief.needs} placeholder="Two bedrooms, a study, a closed kitchen" onChange={(needs) => onChange({ needs })} /></Labeled>
    </div>
  )
}

export const BudgetField = ({ brief, onChange }: Props) => (
  <MoneyField label="Client target budget" hint="Including VAT. The studio compares the estimate with this number." value={brief.targetBudget} onChange={(targetBudget) => onChange({ targetBudget })} />
)
