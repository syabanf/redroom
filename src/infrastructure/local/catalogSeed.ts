import { CABINET_DEFAULT, WORKSHOP_DEFAULT, type CabinetSpec } from '@/domain/cabinet'
import type { AssetCategory, Catalog, MaterialKind, Shape, Texture } from '@/domain/catalog'

type AssetRow = [id: string, name: string, category: AssetCategory, shape: Shape, w: number, d: number, h: number, color: string, price: number, install: number, supplier: string, lead: number, elevation?: number]

const ASSETS: AssetRow[] = [
  ['sofa-3', 'Lembang sofa, 3 seats', 'sofa', 'sofa', 2200, 920, 800, '#8d8a80', 9_850_000, 250_000, 'Rumah Jati', 21],
  ['sofa-2', 'Lembang sofa, 2 seats', 'sofa', 'sofa', 1600, 900, 800, '#b9ab97', 7_450_000, 200_000, 'Rumah Jati', 21],
  ['arm-1', 'Dago armchair', 'sofa', 'armchair', 800, 820, 820, '#b5603a', 4_250_000, 100_000, 'Rumah Jati', 14],
  ['chair-1', 'Ubud dining chair', 'chair', 'chair', 480, 520, 820, '#c79a68', 1_150_000, 25_000, 'Karya Rotan', 14],
  ['chair-2', 'Meridian office chair', 'chair', 'office-chair', 640, 640, 1080, '#3d4248', 2_350_000, 50_000, 'Kantor Prima', 7],
  ['stool-1', 'Canggu bar stool', 'chair', 'stool', 400, 400, 750, '#8a5a35', 890_000, 25_000, 'Karya Rotan', 14],
  ['table-1', 'Dining table, 6 seats', 'table', 'table', 1800, 900, 750, '#b98855', 6_900_000, 200_000, 'Rumah Jati', 21],
  ['table-2', 'Round coffee table', 'table', 'round-table', 900, 900, 380, '#a87647', 2_450_000, 75_000, 'Rumah Jati', 14],
  ['table-3', 'Meeting table, 8 seats', 'table', 'table', 2600, 1200, 750, '#e6e2dc', 11_500_000, 350_000, 'Kantor Prima', 14],
  ['desk-1', 'Desk 120', 'table', 'desk', 1200, 600, 750, '#c9a06f', 2_150_000, 75_000, 'Kantor Prima', 7],
  ['bed-1', 'Batur queen bed', 'bed', 'bed', 1700, 2100, 1050, '#9c8468', 8_750_000, 250_000, 'Rumah Jati', 21],
  ['bed-2', 'Batur single bed', 'bed', 'bed', 1100, 2100, 950, '#b8a58c', 5_250_000, 200_000, 'Rumah Jati', 21],
  ['shelf-1', 'Open bookshelf', 'storage', 'shelf', 1000, 320, 1900, '#a87647', 3_350_000, 100_000, 'Rumah Jati', 14],
  ['tvc-1', 'Low TV cabinet', 'storage', 'cabinet', 1800, 420, 480, '#8a5a35', 4_650_000, 150_000, 'Rumah Jati', 21],
  ['night-1', 'Two-drawer nightstand', 'storage', 'cabinet', 480, 400, 520, '#b98855', 1_250_000, 40_000, 'Rumah Jati', 14],
  ['lamp-1', 'Dome pendant lamp', 'lighting', 'pendant', 480, 480, 900, '#22262b', 1_350_000, 175_000, 'Cahaya Abadi', 7, 1900],
  ['lamp-2', 'Arc floor lamp', 'lighting', 'floor-lamp', 420, 420, 1650, '#c9a35b', 1_850_000, 50_000, 'Cahaya Abadi', 7],
  ['lamp-3', 'LED downlight 9 W', 'lighting', 'downlight', 110, 110, 40, '#f5f2ec', 95_000, 65_000, 'Cahaya Abadi', 3, 2760],
  ['wc-1', 'One-piece toilet', 'sanitary', 'toilet', 380, 690, 760, '#f7f7f5', 3_450_000, 450_000, 'Sanitasi Utama', 7],
  ['basin-1', 'Vanity washbasin 80', 'sanitary', 'basin', 800, 480, 860, '#f7f7f5', 2_950_000, 400_000, 'Sanitasi Utama', 7],
  ['tub-1', 'Built-in bathtub 160', 'sanitary', 'bathtub', 1600, 750, 560, '#f7f7f5', 7_800_000, 1_200_000, 'Sanitasi Utama', 14],
  ['fridge-1', 'Two-door fridge', 'appliance', 'fridge', 700, 700, 1750, '#c4c8cc', 6_750_000, 100_000, 'Elektronik Jaya', 5],
  ['tv-1', 'TV 55 inch', 'appliance', 'tv', 1230, 80, 720, '#121418', 7_250_000, 200_000, 'Elektronik Jaya', 5, 900],
  ['plant-1', 'Fiddle-leaf fig', 'decor', 'plant', 700, 700, 1700, '#3f6b3c', 750_000, 25_000, 'Kebun Kota', 3],
  ['plant-2', 'Table plant', 'decor', 'plant', 280, 280, 450, '#4f7f49', 185_000, 0, 'Kebun Kota', 3],
  ['rug-1', 'Woven rug 240 × 170', 'decor', 'rug', 2400, 1700, 12, '#d8cdbd', 2_650_000, 0, 'Tenun Nusantara', 10],
]

type MaterialRow = [id: string, kind: MaterialKind, name: string, texture: Texture, color: string, repeat: number, price: number, labor: number, waste: number, supplier: string, lead: number, upcharge?: number]

const MATERIALS: MaterialRow[] = [
  ['flo-oak', 'floor', 'SPC vinyl, natural oak', 'wood', '#c8a477', 1200, 215_000, 45_000, 0.07, 'Lantai Kita', 7],
  ['flo-herring', 'floor', 'Teak herringbone parquet', 'herringbone', '#a8733f', 1000, 585_000, 165_000, 0.12, 'Lantai Kita', 21],
  ['flo-tile', 'floor', 'Granite tile 60 × 60, cream', 'tile', '#ddd6ca', 600, 185_000, 95_000, 0.08, 'Granito Sentosa', 7],
  ['flo-dark', 'floor', 'Granite tile 60 × 60, dark grey', 'tile', '#6d6f72', 600, 195_000, 95_000, 0.08, 'Granito Sentosa', 7],
  ['flo-marble', 'floor', 'Ujung Pandang marble', 'marble', '#ece8e1', 1200, 850_000, 225_000, 0.12, 'Granito Sentosa', 28],
  ['flo-carpet', 'floor', 'Office carpet tile', 'carpet', '#5b6067', 500, 165_000, 25_000, 0.05, 'Kantor Prima', 7],
  ['wal-white', 'wall', 'Interior paint, warm white', 'plain', '#f4efe7', 1000, 28_000, 24_000, 0.05, 'Warna Prima', 2],
  ['wal-sage', 'wall', 'Interior paint, sage green', 'plain', '#b5c0a8', 1000, 32_000, 24_000, 0.05, 'Warna Prima', 2],
  ['wal-terra', 'wall', 'Interior paint, terracotta', 'plain', '#cf9577', 1000, 32_000, 24_000, 0.05, 'Warna Prima', 2],
  ['wal-slat', 'wall', 'WPC wood slat panel', 'slats', '#a87647', 160, 325_000, 85_000, 0.08, 'Lantai Kita', 10],
  ['wal-tile', 'wall', 'Wall tile 30 × 60', 'tile', '#e4e7e6', 300, 145_000, 95_000, 0.08, 'Granito Sentosa', 7],
  ['cei-gyp', 'ceiling', 'Gypsum ceiling + paint', 'plain', '#fbfaf7', 1000, 95_000, 65_000, 0.05, 'Warna Prima', 5],
  ['cei-wood', 'ceiling', 'PVC ceiling, wood pattern', 'wood', '#c39a68', 1200, 165_000, 75_000, 0.07, 'Lantai Kita', 7],
  ['fin-white', 'finish', 'HPL matte white', 'plain', '#efede8', 1000, 85_000, 0, 0.1, 'Taco Mitra', 5, 0],
  ['fin-oak', 'finish', 'HPL natural oak', 'wood', '#c9a274', 1000, 98_000, 0, 0.1, 'Taco Mitra', 5, 0.03],
  ['fin-walnut', 'finish', 'HPL walnut', 'wood', '#7a5236', 1000, 105_000, 0, 0.1, 'Taco Mitra', 5, 0.05],
  ['fin-black', 'finish', 'HPL matte black', 'plain', '#2c2e31', 1000, 92_000, 0, 0.1, 'Taco Mitra', 5, 0.03],
  ['fin-veneer', 'finish', 'Real teak veneer', 'wood', '#a4703c', 1000, 245_000, 0, 0.12, 'Rumah Jati', 14, 0.18],
  ['fin-linen', 'finish', 'Ivory linen fabric', 'fabric', '#e3dac9', 400, 165_000, 0, 0.1, 'Tenun Nusantara', 10, 0.06],
  ['fin-green', 'finish', 'Bottle green velvet fabric', 'fabric', '#35513f', 400, 235_000, 0, 0.1, 'Tenun Nusantara', 14, 0.12],
]

const CABINETS: [id: string, name: string, spec: CabinetSpec][] = [
  ['tpl-kitchen', 'Kitchen base cabinets', CABINET_DEFAULT.base],
  ['tpl-upper', 'Kitchen wall cabinets', CABINET_DEFAULT.wall],
  ['tpl-tall', 'Tall cabinet', CABINET_DEFAULT.tall],
  ['tpl-wardrobe', 'Wardrobe, 3 doors', CABINET_DEFAULT.wardrobe],
  ['tpl-book', 'Open bookshelf', { ...CABINET_DEFAULT.tall, width: 1600, height: 2100, depth: 320, doors: 0, sections: 3, shelves: 5, handle: 'none' }],
  ['tpl-tv', 'TV cabinet', { ...CABINET_DEFAULT.base, width: 2000, height: 450, depth: 400, doors: 2, drawers: 2, shelves: 0, countertop: false, plinth: 60 }],
  ['tpl-night', 'Nightstand', { ...CABINET_DEFAULT.base, width: 500, height: 500, depth: 400, doors: 0, drawers: 2, shelves: 0, countertop: false, plinth: 60 }],
]

export const seedCatalog = (): Catalog => ({
  assets: ASSETS.map(([id, name, category, shape, w, d, h, color, price, installCost, supplier, leadDays, elevation = 0]) => ({
    id, sku: id.toUpperCase(), name, category, shape, w, d, h, elevation, color, price, installCost, supplier, leadDays, modelId: null,
  })),
  materials: MATERIALS.map(([id, kind, name, texture, color, repeatMm, pricePerM2, laborPerM2, waste, supplier, leadDays, upcharge = 0]) => ({
    id, sku: id.toUpperCase(), name, kind, texture, color, repeatMm, pricePerM2, laborPerM2, waste, supplier, leadDays, upcharge,
  })),
  cabinets: CABINETS.map(([id, name, spec]) => ({ id, name, spec })),
  workshop: WORKSHOP_DEFAULT,
})
