import { estimate } from '@/domain/estimate'
import { stageOf } from '@/domain/project'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'

/** Every project with its live budget and stage. */
export function usePortfolio() {
  const { projects, catalog } = useServices()
  return useResource('portfolio', async () => {
    const [list, prices] = await Promise.all([projects.list(), catalog.get()])
    return list.map((project) => ({ project, estimate: estimate(project.design, prices, project.rates), stage: stageOf(project) }))
  })
}

export type PortfolioRow = NonNullable<ReturnType<typeof usePortfolio>['data']>[number]
