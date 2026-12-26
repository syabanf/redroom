import { useEffect, useMemo, useState } from 'react'
import { FileUp, LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { ReadPlan, ReadPlanOptions } from '@/application/ports'
import type { PlanImage } from '@/domain/design'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { NumberField } from '../../ui/Labeled'

const DEFAULTS = { page: 1, cut: 1200 }

/** Accepts a drawing by click or drop and hands back the stored plan. A PDF with more sheets or a 3D model first asks which part to use. */
export function PlanDrop({ onPlan, compact = false }: { onPlan: (plan: PlanImage) => void; compact?: boolean }) {
  const { plans } = useServices()
  const act = useAction()
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [choice, setChoice] = useState<{ file: File; read: ReadPlan; options: Required<ReadPlanOptions> } | null>(null)
  const preview = useMemo(() => (choice ? URL.createObjectURL(choice.read.image) : null), [choice])
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  async function run(job: () => Promise<void>) {
    setBusy(true)
    await act(job)
    setBusy(false)
  }
  const store = async (read: ReadPlan) => onPlan(await plans.store(read))
  const take = (file: File, options = DEFAULTS) => run(async () => {
    const read = await plans.read(file, options)
    if (read.pages > 1 || read.modelHeight) setChoice({ file, read, options })
    else await store(read)
  })

  if (choice && preview) {
    const { file, read, options } = choice
    return (
      <div className="space-y-3">
        <div className={cn('flex items-center justify-center rounded-panel border border-line bg-white p-2', compact ? 'h-44' : 'h-80', busy && 'opacity-50')}>
          <img src={preview} alt={`Preview of ${file.name}`} className="max-h-full max-w-full object-contain" />
        </div>
        {read.modelHeight
          ? <NumberField label="Cut the model at height" unit="mm" min={1} max={read.modelHeight} step={100} value={options.cut} onCommit={(cut) => take(file, { ...options, cut })} />
          : <NumberField label={`Page, of ${read.pages}`} min={1} max={read.pages} value={options.page} onCommit={(page) => take(file, { ...options, page: Math.round(page) })} />}
        {read.modelHeight && <p className="text-xs text-muted">Model height {read.modelHeight.toLocaleString('en-GB')} mm. A cut 1,200 mm above the floor usually catches walls, doors and windows. For an upper floor, add the height of that floor.</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="accent" disabled={busy} onClick={() => run(() => store(read))}>Use this plan</Button>
          <Button variant="ghost" disabled={busy} onClick={() => setChoice(null)}>Other file</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          const file = e.dataTransfer.files[0]
          if (file) void take(file)
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-panel border-2 border-dashed text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent',
          over ? 'border-accent bg-accent-soft' : 'border-line-strong hover:bg-raised',
          compact ? 'px-3 py-5' : 'px-6 py-10',
          busy && 'pointer-events-none opacity-60',
        )}
      >
        {busy ? <LoaderCircle aria-hidden className="size-6 animate-spin text-muted" /> : <FileUp aria-hidden className="size-6 text-muted" />}
        <span className="text-sm font-semibold">{busy ? 'Reading the plan' : 'Choose or drop a plan file'}</span>
        <span className="text-xs text-muted">Architect drawings in PDF or DXF, 3D models in GLB, photos in JPG, PNG or WebP. Maximum 40 MB.</span>
        <input
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.pdf,.dxf,.glb"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void take(file)
          }}
        />
      </label>
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(async () => store(await plans.sample()))}>Use a sample plan</Button>
    </div>
  )
}
