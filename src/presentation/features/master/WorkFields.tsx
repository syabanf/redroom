import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { EMPLOYMENTS, sameName, type WorkProfile } from '@/domain/master'
import { DISCIPLINE, type Discipline } from '@/domain/project'
import { Button } from '../../ui/Button'
import { Input, Select } from '../../ui/Field'
import { DISCIPLINE_ICON } from '../../ui/icons'
import { Labeled, MoneyField } from '../../ui/Labeled'
import { useListNames } from './useListNames'

const CHIP = 'flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium'
const HEAD = 'mb-1.5 text-xs font-semibold text-body'

/** Skills, project types and terms of an employee. */
export function WorkFields({ work, onChange }: { work: WorkProfile; onChange: (patch: Partial<WorkProfile>) => void }) {
  const [typed, setTyped] = useState('')
  const skills = useListNames('skills')
  const has = (skill: string) => work.skills.some((s) => sameName(s, skill))
  const add = () => {
    const skill = typed.trim()
    if (skill && !has(skill)) onChange({ skills: [...work.skills, skill] })
    setTyped('')
  }
  return (
    <>
      <fieldset>
        <legend className={HEAD}>Project types handled</legend>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(DISCIPLINE) as Discipline[]).map((d) => {
            const Icon = DISCIPLINE_ICON[d]
            const on = work.disciplines.includes(d)
            return <button key={d} type="button" aria-pressed={on} onClick={() => onChange({ disciplines: on ? work.disciplines.filter((x) => x !== d) : [...work.disciplines, d] })} className={cn(CHIP, on ? 'bg-invert text-on-invert' : 'bg-raised text-muted hover:text-fg')}><Icon aria-hidden className="size-4" />{DISCIPLINE[d]}</button>
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className={HEAD}>Skills</legend>
        <div className="flex flex-wrap gap-1.5">
          {work.skills.map((skill) => <button key={skill} type="button" aria-label={`Delete ${skill}`} onClick={() => onChange({ skills: work.skills.filter((s) => s !== skill) })} className={cn(CHIP, 'bg-invert text-on-invert')}>{skill}<X aria-hidden className="size-3.5" /></button>)}
          {skills.filter((s) => !has(s)).map((skill) => <button key={skill} type="button" onClick={() => onChange({ skills: [...work.skills, skill] })} className={cn(CHIP, 'bg-raised text-muted hover:text-fg')}><Plus aria-hidden className="size-3.5" />{skill}</button>)}
        </div>
        <div className="mt-2 flex gap-2">
          <Input className="min-w-0 flex-1" aria-label="Other skill" placeholder="Other skill" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <Button disabled={!typed.trim()} onClick={add}>Add</Button>
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Labeled label="Employment"><Select className="w-full" value={work.employment} onChange={(e) => onChange({ employment: e.target.value })} options={[{ value: '', label: 'Not filled in' }, ...EMPLOYMENTS.map((e) => ({ value: e, label: e }))]} /></Labeled>
        <Labeled label="Start date"><Input type="date" value={work.joined} onChange={(e) => onChange({ joined: e.target.value })} /></Labeled>
      </div>
      <MoneyField label="Day rate" value={work.dayRate} onChange={(dayRate) => onChange({ dayRate })} />
      <Labeled label="Certificates"><Input placeholder="SKK Ahli Muda, valid until 2028" value={work.certificates} onChange={(e) => onChange({ certificates: e.target.value })} /></Labeled>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium"><input type="checkbox" className="size-5 accent-accent" checked={work.onLeave} onChange={(e) => onChange({ onLeave: e.target.checked })} />On leave</label>
    </>
  )
}
