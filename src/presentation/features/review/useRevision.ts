import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'

/** One frozen revision with its project and the catalog its 3D view needs. */
export function useRevision(projectId: string, revisionId: string) {
  const { projects, catalog } = useServices()
  return useResource(`revision-${projectId}-${revisionId}`, async () => {
    const [project, prices] = await Promise.all([projects.get(projectId), catalog.get()])
    const revision = project.revisions.find((r) => r.id === revisionId)
    if (!revision) throw new Error('This revision was not found.')
    return { project, revision, catalog: prices }
  })
}
