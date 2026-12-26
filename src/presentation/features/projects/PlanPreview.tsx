import type { PlanImage } from '@/domain/design'
import { useFileUrl } from '../../hooks/useFileUrl'
import { Button } from '../../ui/Button'

/** The stored drawing before it lands in a project. */
export function PlanPreview({ plan, onReplace }: { plan: PlanImage; onReplace: () => void }) {
  const url = useFileUrl(plan.imageId)
  return (
    <div className="space-y-3">
      <div className="flex h-72 items-center justify-center rounded-panel border border-line bg-white p-3">
        {url && <img src={url} alt="Uploaded plan" className="max-h-full max-w-full object-contain" />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{plan.calibrated ? 'The scale came from the file.' : 'Set the scale in the studio: draw one line, then type its real length.'}</p>
        <Button size="sm" onClick={onReplace}>Replace plan</Button>
      </div>
    </div>
  )
}
