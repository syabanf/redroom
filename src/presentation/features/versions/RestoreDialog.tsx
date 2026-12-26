import type { Project, Revision } from '@/domain/project'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'

export function RestoreDialog({ project, revision, onClose, onRestored }: { project: Project; revision: Revision; onClose: () => void; onRestored: (project: Project) => void }) {
  const { projects } = useServices()
  const act = useAction()
  return (
    <Dialog title={`Restore revision ${revision.number}?`} description="The studio continues from this revision. Changes that are in no revision yet are saved as a new one first, so nothing is lost." onClose={onClose}>
      <Button variant="accent" singleFlight onClick={async () => {
        const result = await act(() => projects.restore(project.id, revision.id), `Revision ${revision.number} restored`)
        if (result) onRestored(result.value)
      }}>Restore design</Button>
    </Dialog>
  )
}
