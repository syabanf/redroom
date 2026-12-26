import type { CabinetTemplate, Workshop } from './cabinet'

export type MaterialKind = 'floor' | 'wall' | 'ceiling' | 'finish'
export type Texture = 'plain' | 'wood' | 'herringbone' | 'tile' | 'marble' | 'carpet' | 'slats' | 'fabric'

export interface Material {
  id: string
  sku: string
  name: string
  kind: MaterialKind
  texture: Texture
  color: string
  /** Real size of one texture repeat. */
  repeatMm: number
  pricePerM2: number
  laborPerM2: number
  /** Extra to order for cuts and breakage, as a ratio. */
  waste: number
  supplier: string
  leadDays: number
  /** Ratio added to a furniture price when this finish replaces its default. Finishes only. */
  upcharge: number
}

export type AssetCategory = 'sofa' | 'chair' | 'table' | 'bed' | 'storage' | 'lighting' | 'sanitary' | 'appliance' | 'decor'

export type Shape =
  | 'sofa'
  | 'armchair'
  | 'chair'
  | 'office-chair'
  | 'stool'
  | 'table'
  | 'round-table'
  | 'desk'
  | 'bed'
  | 'shelf'
  | 'cabinet'
  | 'pendant'
  | 'floor-lamp'
  | 'downlight'
  | 'toilet'
  | 'basin'
  | 'bathtub'
  | 'fridge'
  | 'tv'
  | 'plant'
  | 'rug'
  | 'model'

export interface Asset {
  id: string
  sku: string
  name: string
  category: AssetCategory
  shape: Shape
  w: number
  d: number
  h: number
  elevation: number
  color: string
  price: number
  installCost: number
  supplier: string
  leadDays: number
  /** Stored GLB file, for assets with shape `model`. */
  modelId: string | null
}

export interface Catalog {
  assets: Asset[]
  materials: Material[]
  cabinets: CabinetTemplate[]
  workshop: Workshop
}

export const CATEGORY_LABEL: Record<AssetCategory, string> = {
  sofa: 'Sofas & armchairs',
  chair: 'Chairs',
  table: 'Tables',
  bed: 'Beds',
  storage: 'Storage',
  lighting: 'Lamps',
  sanitary: 'Sanitary ware',
  appliance: 'Electronics',
  decor: 'Decor',
}

export const MATERIAL_LABEL: Record<MaterialKind, string> = {
  floor: 'Floor',
  wall: 'Wall',
  ceiling: 'Ceiling',
  finish: 'Furniture finish',
}

export function searchAssets(assets: readonly Asset[], query: string, category: AssetCategory | 'all'): Asset[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return assets.filter((a) => {
    const text = `${a.name} ${a.sku} ${a.supplier} ${CATEGORY_LABEL[a.category]}`.toLowerCase()
    return (category === 'all' || a.category === category) && words.every((w) => text.includes(w))
  })
}
