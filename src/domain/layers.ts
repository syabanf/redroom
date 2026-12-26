import type { Floor, PlacedItem } from './design'
import { mepOf } from './mep'
import { MEP_GROUPS, SYSTEM_LABEL, SYSTEMS, type MepGroup, type System } from './mepCatalog'

type BuildingLayer = 'walls' | 'openings' | 'finishes' | 'ceiling' | 'blocks' | 'items' | 'cabinets' | 'dimensions' | 'labels' | 'trace' | 'grid'
export type LayerId = BuildingLayer | System
export type LayerView = '2D' | '3D'
type LayerGroup = 'building' | 'interior' | MepGroup | 'notes'

const BOTH: readonly LayerView[] = ['2D', '3D']
/** Each layer with the views that draw it. */
export const LAYER: Record<LayerId, { label: string; views: readonly LayerView[] }> = {
  walls: { label: 'Walls', views: BOTH },
  openings: { label: 'Doors and windows', views: BOTH },
  finishes: { label: 'Floor and wall materials', views: BOTH },
  ceiling: { label: 'Ceiling', views: ['3D'] },
  blocks: { label: 'Modeled shapes', views: BOTH },
  items: { label: 'Furniture', views: BOTH },
  cabinets: { label: 'Custom furniture', views: BOTH },
  ...(Object.fromEntries(SYSTEMS.map((s) => [s, { label: SYSTEM_LABEL[s], views: BOTH }])) as Record<System, { label: string; views: readonly LayerView[] }>),
  dimensions: { label: 'Dimension lines', views: BOTH },
  labels: { label: 'Room names and areas', views: ['2D'] },
  trace: { label: 'Original plan image', views: ['2D'] },
  grid: { label: 'Grid', views: ['2D'] },
}
export const LAYER_IDS = Object.keys(LAYER) as LayerId[]

export const LAYER_GROUPS: readonly { id: LayerGroup; label: string; layers: readonly LayerId[] }[] = [
  { id: 'building', label: 'Building', layers: ['walls', 'openings', 'finishes', 'ceiling', 'blocks'] },
  { id: 'interior', label: 'Interior', layers: ['items', 'cabinets'] },
  ...(Object.keys(MEP_GROUPS) as MepGroup[]).map((id) => ({ id, label: MEP_GROUPS[id].label, layers: MEP_GROUPS[id].systems })),
  { id: 'notes', label: 'Annotations', layers: ['dimensions', 'labels', 'trace', 'grid'] },
]

export const layerOfItem = (item: PlacedItem): LayerId => (item.cabinet ? 'cabinets' : 'items')

/** Shows or hides several layers at once. */
export const withLayers = (hidden: readonly LayerId[], layers: readonly LayerId[], show: boolean): LayerId[] =>
  show ? hidden.filter((l) => !layers.includes(l)) : [...new Set([...hidden, ...layers])]

/** Leaves only these layers, with the walls and openings that give them a place. */
export const onlyLayers = (layers: readonly LayerId[]): LayerId[] => LAYER_IDS.filter((l) => !layers.includes(l) && l !== 'walls' && l !== 'openings')

/** Layers this floor has nothing on, so a switch for them would do nothing. */
export function emptyLayers(floor: Floor): LayerId[] {
  const { points, runs } = mepOf(floor)
  return [
    ...(floor.plan?.visible ? [] : ['trace' as const]),
    ...(floor.items.some((i) => i.cabinet) ? [] : ['cabinets' as const]),
    ...(floor.blocks?.length ? [] : ['blocks' as const]),
    ...(points.length + runs.length ? [] : SYSTEMS),
  ]
}
