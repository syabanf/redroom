import { useCallback, useState } from 'react'
import { LAYER_IDS, type LayerId } from '@/domain/layers'

const keyOf = (projectId: string) => `redroom-layers-${projectId}`

function read(projectId: string): LayerId[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(keyOf(projectId)) ?? '[]')
    return Array.isArray(stored) ? LAYER_IDS.filter((l) => stored.includes(l)) : []
  } catch {
    return []
  }
}

/** The hidden layers of one project, kept in this browser between visits. */
export function useStoredLayers(projectId: string) {
  const [hidden, setHidden] = useState(() => read(projectId))
  const set = useCallback((next: LayerId[]) => {
    setHidden(next)
    try {
      localStorage.setItem(keyOf(projectId), JSON.stringify(next))
    } catch {
      // Blocked storage: the choice lasts for this visit only.
    }
  }, [projectId])
  return [hidden, set] as const
}
