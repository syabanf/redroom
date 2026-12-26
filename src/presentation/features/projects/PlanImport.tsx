import { useState } from 'react'
import { CircleAlert } from 'lucide-react'
import { useNavigate } from 'react-router'
import type { PlanImage } from '@/domain/design'
import type { Project } from '@/domain/project'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Select } from '../../ui/Field'
import { Labeled } from '../../ui/Labeled'
import { PlanDrop } from './PlanDrop'
import { PlanPreview } from './PlanPreview'

const NEW = 'new'

/** Puts an architect's drawing under one floor of this project and opens it in the studio. */
export function PlanImport({ project, onClose }: { project: Project; onClose: () => void }) {
  const { projects } = useServices()
  const act = useAction()
  const navigate = useNavigate()
  const { floors } = project.design
  const [plan, setPlan] = useState<PlanImage | null>(null)
  const [floorId, setFloorId] = useState((floors.find((f) => !f.plan && f.walls.length === 0) ?? floors[0]!).id)
  const floor = floors.find((f) => f.id === floorId)
  return (
    <Dialog variant="side" title="Import floor plan" description={project.name} onClose={onClose}>
      <div className="space-y-4 overflow-y-auto p-1">
        {plan ? <PlanPreview plan={plan} onReplace={() => setPlan(null)} /> : <PlanDrop onPlan={setPlan} />}
        <Labeled label="Place on floor">
          <Select className="w-full" value={floorId} onChange={(e) => setFloorId(e.target.value)} options={[...floors.map((f) => ({ value: f.id, label: f.plan ? `${f.name} (already has a plan)` : f.name })), { value: NEW, label: 'New floor' }]} />
        </Labeled>
        {floor?.plan && <p className="flex gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />The old plan on {floor.name} will be replaced. Existing walls and furniture stay.</p>}
        <Button variant="accent" singleFlight className="w-full" disabled={!plan} onClick={async () => {
          const result = await act(() => projects.attachPlan(project.id, plan!, floor?.id ?? null), 'Plan placed')
          if (result) await navigate(`/projects/${project.id}/studio?floor=${(floor ?? result.value.design.floors.at(-1)!).id}`)
        }}>Place and open studio</Button>
        <p className="text-xs text-muted">{plan ? 'In the studio, click Read walls from plan, then check the result.' : 'Choose a plan file first.'}</p>
      </div>
    </Dialog>
  )
}
