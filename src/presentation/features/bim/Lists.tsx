import { useState } from 'react'
import { CircleCheck, Crosshair, Download, DoorOpen, Pipette, PencilRuler } from 'lucide-react'
import { Link } from 'react-router'
import { toCsv } from '@/lib/csv'
import { cn } from '@/lib/cn'
import { CATEGORY, scheduleOf, type BimModel, type Category } from '@/domain/bim'
import { CLASH_LABEL, type Clash, type ClashKind } from '@/domain/clash'
import { Tag, type Tone } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { download, fileName } from '../../ui/download'
import { FilterChips } from '../../ui/FilterChips'
import { ALL_ICON } from '../../ui/icons'
import { EmptyState } from '../../ui/States'

const decimal = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 2 })

/** Counts of one kind of element per level. A row selects its elements in every view. */
export function ScheduleView({ model, category, code, selected, onSelect }: { model: BimModel; category: Category; code: string; selected: ReadonlySet<string>; onSelect: (ids: string[]) => void }) {
  const rows = scheduleOf(model, category)
  const measure = category === 'pipe' ? { label: 'Length (m)', of: (r: (typeof rows)[number]) => r.length / 1000 } : ['wall', 'slab', 'ceiling', 'space'].includes(category) ? { label: 'Area (m²)', of: (r: (typeof rows)[number]) => r.area } : null
  if (rows.length === 0) return <div className="p-4"><EmptyState title={`The ${CATEGORY[category].toLowerCase()} schedule is empty`}>Draw in the studio and this schedule fills itself.</EmptyState></div>
  const head = ['Floor', 'Mark', 'Type', 'Size (mm)', ...(measure ? [measure.label] : []), 'Quantity']
  return (
    <div className="absolute inset-0 overflow-auto">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-raised text-muted">
          <tr>{head.map((h, i) => <th key={h} scope="col" className={cn('px-3 py-2 font-semibold whitespace-nowrap', i >= 4 && 'text-right')}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => {
            const active = r.ids.some((id) => selected.has(id))
            return (
              <tr key={r.key} onClick={() => onSelect(r.ids)} className={cn('cursor-pointer', active ? 'bg-accent-soft' : 'hover:bg-raised')}>
                <td className="px-3 py-2 whitespace-nowrap">{r.level}</td>
                <td className="px-3 py-2"><button type="button" aria-pressed={active} className="cursor-pointer font-semibold">{r.mark}</button></td>
                <td className="px-3 py-2">{r.name}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular">{r.size}</td>
                {measure && <td className="px-3 py-2 text-right tabular">{decimal(measure.of(r))}</td>}
                <td className="px-3 py-2 text-right font-semibold tabular">{r.count}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="p-3">
        <Button size="sm" onClick={() => download(`${fileName(code, 'schedule', CATEGORY[category])}.csv`, toCsv([head, ...rows.map((r) => [r.level, r.mark, r.name, r.size, ...(measure ? [decimal(measure.of(r))] : []), String(r.count)])]))}><Download aria-hidden className="size-3.5" />Download CSV</Button>
      </div>
    </div>
  )
}

const KIND_TONE: Record<ClashKind, Tone> = { clash: 'danger', clearance: 'warning', sleeve: 'info' }
const KIND_ICON = { clash: Crosshair, clearance: DoorOpen, sleeve: Pipette }

export function ClashView({ clashes, model, projectId, current, onSelect }: { clashes: readonly Clash[]; model: BimModel; projectId: string; current: string | null; onSelect: (clash: Clash) => void }) {
  const [kind, setKind] = useState<ClashKind | 'all'>('all')
  if (clashes.length === 0) return <div className="p-4"><EmptyState title="No clashes"><CircleCheck aria-hidden className="mr-1 inline size-4 text-success" />Furniture, doors and MEP lines stay clear of each other.</EmptyState></div>
  return (
    <div className="absolute inset-0 overflow-y-auto p-3">
      <FilterChips<ClashKind | 'all'> look="line" label="Finding type" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All', icon: ALL_ICON, count: clashes.length }, ...(Object.keys(CLASH_LABEL) as ClashKind[]).map((value) => ({ value, label: CLASH_LABEL[value], icon: KIND_ICON[value], count: clashes.filter((c) => c.kind === value).length }))]} />
      <ul className="mt-2 space-y-1">
        {clashes.filter((c) => kind === 'all' || c.kind === kind).map((c) => (
          <li key={c.id} className={cn('flex items-center gap-2 rounded-xl', current === c.id ? 'bg-accent-soft' : 'hover:bg-raised')}>
            <button type="button" aria-pressed={current === c.id} onClick={() => onSelect(c)} className="min-w-0 flex-1 cursor-pointer px-3 py-2 text-left text-xs">
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold"><Tag tone={KIND_TONE[c.kind]}>{CLASH_LABEL[c.kind]}</Tag>{c.a.mark} {c.a.name} and {c.b.mark} {c.b.name}</span>
              <span className="text-muted">{model.levels.find((l) => l.id === c.a.levelId)!.name}. {c.detail}</span>
            </button>
            <Link to={`/projects/${projectId}/studio?floor=${c.a.levelId}${c.a.system ? '&panel=mep' : ''}`} aria-label="Fix in studio" title="Fix in studio" className={buttonStyles({ size: 'icon-sm', variant: 'ghost' })}><PencilRuler aria-hidden className="size-4" /></Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
