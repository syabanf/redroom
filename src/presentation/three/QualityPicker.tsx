import { useState } from 'react'
import { Gauge } from 'lucide-react'
import { number } from '@/lib/format'
import { TIER_LABEL, TIER_NOTE, TIERS } from '@/domain/device'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Tabs } from '../ui/Tabs'
import { chooseTier, measureAgain, useQuality } from './quality'

/** What the app measured on this computer and the 3D quality that follows from it. */
export function QualityPicker() {
  const { choice, facts, rating, tier } = useQuality()
  const rows = [
    ['Graphics card', facts.gpu ?? 'Not readable'],
    ['Test picture', facts.testMs === null ? 'Could not run' : `${number(facts.testMs)} ms`],
    ['Processor', `${facts.cores} cores`],
    ['Memory', facts.memoryGb === null ? 'Not shared by the browser' : facts.memoryGb === 8 ? '8 GB or more' : `${facts.memoryGb} GB`],
  ]
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-raised p-4">
        <p className="text-xs text-muted">Result for this laptop</p>
        <p className="font-display text-xl font-bold">{TIER_LABEL[rating.tier]}</p>
        <p className="text-sm text-body">{rating.reason}</p>
      </div>
      <dl className="space-y-1.5 text-sm">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="shrink-0 text-muted">{k}</dt><dd className="min-w-0 text-right font-medium break-words tabular">{v}</dd></div>)}
      </dl>
      <div>
        <Tabs label="3D quality" value={choice} onChange={chooseTier} options={[{ value: 'auto', label: 'Automatic' }, ...TIERS.map((value) => ({ value, label: TIER_LABEL[value] }))]} />
        <p className="mt-2 text-sm text-muted">{TIER_NOTE[tier]}</p>
      </div>
      <Button size="sm" onClick={measureAgain}>Measure again</Button>
    </div>
  )
}

/** Shows the tier in use and opens the picker. */
export function QualityButton() {
  const [open, setOpen] = useState(false)
  const { tier } = useQuality()
  return (
    <>
      <Button variant="card" size="sm" title="3D quality" aria-label={`3D quality: ${TIER_LABEL[tier]}`} onClick={() => setOpen(true)}><Gauge aria-hidden className="size-4" /><span className="max-sm:sr-only">{TIER_LABEL[tier]}</span></Button>
      {open && <Dialog title="3D quality" description="Redroom measures this laptop, then picks a quality that runs smoothly." onClose={() => setOpen(false)}><QualityPicker /></Dialog>}
    </>
  )
}
