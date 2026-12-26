import { buildCabinet, CABINET_DEFAULT, type CabinetSpec, type CabinetTemplate, type Handle } from './cabinet'
import type { Catalog, Material } from './catalog'

export type Piece = 'wardrobe' | 'kitchen' | 'upper' | 'tall' | 'books' | 'tv' | 'night'
export type Contents = 'closed' | 'drawers' | 'open'

/** What the client answers before the studio proposes anything. */
export interface Wishes {
  style: string
  piece: Piece
  width: number
  height: number
  depth: number
  contents: Contents
  /** Workshop cost ceiling, or 0 when the client has none. */
  budget: number
}

export interface Proposal {
  tier: string
  template: Omit<CabinetTemplate, 'id'>
  cost: number
  /** Board and hinge in words. */
  build: string
  finish: Material | undefined
}

type Size = Pick<Wishes, 'width' | 'height' | 'depth'>

export const PIECE: Record<Piece, { label: string; base: CabinetSpec; size: Size; contents: Contents; plinth?: number }> = {
  wardrobe: { label: 'Wardrobe', base: CABINET_DEFAULT.wardrobe, size: { width: 1800, height: 2400, depth: 600 }, contents: 'closed' },
  kitchen: { label: 'Kitchen base cabinets', base: CABINET_DEFAULT.base, size: { width: 2400, height: 860, depth: 600 }, contents: 'drawers' },
  upper: { label: 'Kitchen wall cabinets', base: CABINET_DEFAULT.wall, size: { width: 2400, height: 720, depth: 350 }, contents: 'closed' },
  tall: { label: 'Tall cabinet', base: CABINET_DEFAULT.tall, size: { width: 600, height: 2200, depth: 600 }, contents: 'closed' },
  books: { label: 'Bookshelf', base: CABINET_DEFAULT.tall, size: { width: 1600, height: 2100, depth: 320 }, contents: 'open' },
  tv: { label: 'TV cabinet', base: CABINET_DEFAULT.base, size: { width: 2000, height: 450, depth: 400 }, contents: 'drawers', plinth: 60 },
  night: { label: 'Nightstand', base: CABINET_DEFAULT.base, size: { width: 500, height: 500, depth: 400 }, contents: 'drawers', plinth: 60 },
}

export const CONTENTS: Record<Contents, { label: string; hint: string }> = {
  closed: { label: 'Closed doors', hint: 'Contents hidden, tidy look' },
  drawers: { label: 'Many drawers', hint: 'For small and folded things' },
  open: { label: 'Open shelves', hint: 'For books and display pieces' },
}

/** Finishes by catalog id, the most typical first, and the handle that goes with the look. */
export const STYLE_LOOK: Record<string, { hint: string; finishes: string[]; handle: Handle }> = {
  Japandi: { hint: 'Light wood, calm lines, no handles', finishes: ['fin-oak', 'fin-white', 'fin-veneer'], handle: 'none' },
  Scandinavian: { hint: 'White and oak, small handles', finishes: ['fin-white', 'fin-oak'], handle: 'knob' },
  'Modern minimalist': { hint: 'Plain white or black fronts', finishes: ['fin-white', 'fin-black'], handle: 'none' },
  Industrial: { hint: 'Matte black and dark wood', finishes: ['fin-black', 'fin-walnut'], handle: 'bar' },
  Tropical: { hint: 'Warm teak and walnut', finishes: ['fin-veneer', 'fin-walnut', 'fin-oak'], handle: 'bar' },
  'Modern classic': { hint: 'Walnut with knobs', finishes: ['fin-walnut', 'fin-veneer', 'fin-white'], handle: 'knob' },
}

/** Doors, drawers and open columns that fit the size within what the workshop can build. */
function layout(contents: Contents, { width, height }: Size): Pick<CabinetSpec, 'doors' | 'drawers' | 'shelves' | 'sections'> {
  const shelves = Math.max(0, Math.min(6, Math.round(height / 400) - 1))
  if (contents === 'open') return { doors: 0, drawers: 0, shelves, sections: Math.ceil(width / 800) }
  const columns = Math.ceil(width / 600)
  if (contents === 'closed') return { doors: columns, drawers: 0, shelves, sections: 0 }
  return { doors: columns - 1, drawers: Math.max(1, Math.min(4, Math.floor(height / 200))), shelves, sections: 0 }
}

const TIERS = [
  { tier: 'Economy', board: 'mdf18', hinge: 'standard', build: 'MDF 18 mm, standard hinges' },
  { tier: 'Balanced', board: 'ply18', hinge: 'softclose', build: 'Plywood 18 mm, soft-close hinges' },
  { tier: 'Premium', board: 'ply18', hinge: 'softclose', build: 'Plywood 18 mm, soft-close hinges' },
] as const

/** The style's finishes that the catalog still holds. */
export const finishesFor = (style: string, catalog: Catalog): Material[] =>
  (STYLE_LOOK[style]?.finishes ?? []).flatMap((id) => catalog.materials.filter((m) => m.id === id))

/** Three buildable versions of one wish. Fixed rules decide, so the same answers give the same furniture. */
export function proposeFurniture(wishes: Wishes, catalog: Catalog): Proposal[] {
  const { style, piece, width, height, depth } = wishes
  const { label, base, plinth } = PIECE[piece]
  const palette = finishesFor(style, catalog)
  const dearest = palette.toSorted((a, b) => b.pricePerM2 - a.pricePerM2)[0]
  const typical = palette.find((m) => m !== dearest) ?? dearest
  return TIERS.map(({ tier, board, hinge, build }) => {
    const finish = tier === 'Premium' ? dearest : typical
    const spec: CabinetSpec = {
      ...base, width, height, depth, ...layout(wishes.contents, wishes), board, hinge, plinth,
      handle: STYLE_LOOK[style]?.handle ?? base.handle,
      finishId: finish?.id ?? base.finishId,
      countertop: piece === 'kitchen',
    }
    return { tier, build, finish, template: { name: `${label} ${style} ${tier.toLowerCase()}`, spec }, cost: buildCabinet(spec, finish, catalog.workshop).cost.total }
  })
}
