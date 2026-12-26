import type { ListKind } from '@/domain/lists'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'

/** The choices of one list. Empty while it loads. */
export function useListNames(kind: ListKind): string[] {
  const { lists } = useServices()
  return useResource(`list-${kind}`, () => lists.names(kind)).data ?? []
}
