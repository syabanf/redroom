import { CABINET_DEFAULT, type CabinetSpec } from '@/domain/cabinet'
import type { Catalog } from '@/domain/catalog'
import { emptyDesign, emptyFloor, OPENING_DEFAULT, type Design, type Floor, type OpeningType, type PlacedItem, type WallKind } from '@/domain/design'
import { estimate } from '@/domain/estimate'
import { addRevision, decideRevision, sendRevision, type Brief, type CompanySettings, type Project } from '@/domain/project'
import { syncRooms } from '@/domain/rooms'
import type { Point } from '@/domain/geometry'

export const seedSettings: CompanySettings = {
  name: 'Studio Redroom',
  address: 'Jl. Contoh No. 10, Jakarta Selatan',
  phone: '021 0000 0000',
  designer: 'Ayu Prameswari',
  rates: { overhead: 0.08, margin: 0.2, tax: 0.11 },
  validDays: 14,
}

type WallRow = [id: string, ax: number, ay: number, bx: number, by: number, thickness: number, kind?: WallKind]
type OpeningRow = [wallId: string, type: OpeningType, at: number, width?: number, height?: number, sill?: number]
type RoomRow = [name: string, x: number, y: number, floor: string, wall: string, ceiling: string]
/** Rotation 0 faces down the plan, 90 left, 180 up, 270 right. */
type ItemRow = [assetId: string, x: number, y: number, rotation?: number, finishId?: string]
type CabinetRow = [name: string, spec: Partial<CabinetSpec> & Pick<CabinetSpec, 'type'>, x: number, y: number, rotation: number, elevation?: number]

function buildFloor(catalog: Catalog, name: string, rows: { walls: WallRow[]; openings: OpeningRow[]; rooms: RoomRow[]; items: ItemRow[]; cabinets?: CabinetRow[] }): Floor {
  const point = (x: number, y: number): Point => ({ x, y })
  const items = rows.items.map(([assetId, x, y, rotation = 0, finishId], i): PlacedItem => {
    const asset = catalog.assets.find((a) => a.id === assetId)
    if (!asset) throw new Error(`Sample asset "${assetId}" is not in the catalog`)
    return { id: `item-${i}`, assetId, cabinet: null, name: asset.name, x, y, elevation: asset.elevation, rotation, w: asset.w, d: asset.d, h: asset.h, finishId: finishId ?? null }
  })
  const cabinets = (rows.cabinets ?? []).map(([label, partial, x, y, rotation, elevation = 0], i): PlacedItem => {
    const cabinet = { ...CABINET_DEFAULT[partial.type], ...partial }
    return { id: `cabinet-${i}`, assetId: null, cabinet, name: label, x, y, elevation, rotation, w: cabinet.width, d: cabinet.depth, h: cabinet.height, finishId: null }
  })
  return syncRooms({
    ...emptyFloor(name),
    walls: rows.walls.map(([id, ax, ay, bx, by, thickness, kind = 'existing']) => ({ id, a: point(ax, ay), b: point(bx, by), thickness, kind })),
    openings: rows.openings.map(([wallId, type, at, width, height, sill], i) => {
      const base = OPENING_DEFAULT[type]
      return { id: `opening-${i}`, wallId, type, at, width: width ?? base.width, height: height ?? base.height, sill: sill ?? base.sill, kind: 'existing' as const }
    }),
    rooms: rows.rooms.map(([label, x, y, floorId, wallId, ceilingId], i) => ({ id: `room-${i}`, name: label, anchor: point(x, y), floorId, wallId, ceilingId })),
    items: [...items, ...cabinets],
  })
}

export const apartmentFloor = (catalog: Catalog): Floor =>
  buildFloor(catalog, 'Floor 1', {
    walls: [
      ['w-top', 2800, 0, 12800, 0, 150],
      ['w-right', 12800, 0, 12800, 10900, 150],
      ['w-bottom', 5400, 10900, 12800, 10900, 150],
      ['w-kitchen-left', 5400, 3200, 5400, 10900, 150],
      ['w-study-bottom', 0, 7000, 5400, 7000, 150],
      ['w-left', 0, 3200, 0, 7000, 150],
      ['w-mid', 0, 3200, 6800, 3200, 150],
      ['w-bed-left', 2800, 0, 2800, 3200, 150],
      ['w-bed-right', 6800, 0, 6800, 3200, 100],
      ['w-bath-bottom', 6800, 2300, 9000, 2300, 100],
      ['w-master-left', 9000, 0, 9000, 3700, 100],
      ['w-master-bottom', 9000, 3700, 12800, 3700, 100],
      ['w-kitchen-top', 5400, 7000, 8200, 7000, 100, 'new'],
      ['w-kitchen-right', 8200, 7000, 8200, 10900, 100, 'new'],
    ],
    openings: [
      ['w-mid', 'door', 6100],
      ['w-bath-bottom', 'door', 1100, 750],
      ['w-master-left', 'door', 3000],
      ['w-kitchen-left', 'door', 1200],
      ['w-kitchen-top', 'door', 1500, 1500, 2300],
      ['w-bottom', 'door', 3700, 1000],
      ['w-top', 'window', 2200, 1600],
      ['w-top', 'window', 5100, 600, 600, 1500],
      ['w-right', 'window', 1800, 1800, 1500, 700],
      ['w-right', 'window', 5400, 2000, 1800, 400],
      ['w-right', 'window', 8600, 2200, 1800, 400],
      ['w-left', 'window', 1900, 1600],
      ['w-bottom', 'window', 1400, 1200, 900, 1200],
    ],
    rooms: [
      ['Kids bedroom', 4800, 1600, 'flo-oak', 'wal-sage', 'cei-gyp'],
      ['Bathroom', 7900, 1100, 'flo-dark', 'wal-tile', 'cei-gyp'],
      ['Main bedroom', 10900, 1800, 'flo-oak', 'wal-white', 'cei-gyp'],
      ['Study', 2700, 5100, 'flo-oak', 'wal-white', 'cei-gyp'],
      ['Kitchen', 6800, 8900, 'flo-tile', 'wal-white', 'cei-gyp'],
      ['Living room', 10500, 7000, 'flo-oak', 'wal-white', 'cei-gyp'],
    ],
    items: [
      ['bed-1', 10950, 1130],
      ['night-1', 9780, 280],
      ['night-1', 12120, 280],
      ['bed-2', 3930, 2560, 270],
      ['desk-1', 5300, 380],
      ['chair-2', 5300, 950, 180],
      ['shelf-1', 6580, 1500, 90],
      ['wc-1', 7300, 430],
      ['basin-1', 8480, 320],
      ['tub-1', 8560, 1430, 90],
      ['desk-1', 380, 5100, 270],
      ['chair-2', 950, 5100, 90],
      ['shelf-1', 1500, 6760, 180],
      ['shelf-1', 2520, 6760, 180],
      ['arm-1', 4500, 6250, 135],
      ['plant-1', 4850, 3700],
      ['table-1', 10800, 5400],
      ['chair-1', 10250, 4800], ['chair-1', 10800, 4800], ['chair-1', 11350, 4800],
      ['chair-1', 10250, 6000, 180], ['chair-1', 10800, 6000, 180], ['chair-1', 11350, 6000, 180],
      ['lamp-1', 10450, 5400],
      ['lamp-1', 11150, 5400],
      ['rug-1', 10250, 8450, 90],
      ['sofa-3', 11700, 8450, 90],
      ['table-2', 10250, 8450],
      ['tvc-1', 8470, 8450, 270],
      ['tv-1', 8300, 8450, 270],
      ['plant-1', 12300, 10350],
      ['lamp-2', 12350, 7000],
      ['fridge-1', 5840, 7480, 270],
      ['lamp-3', 6400, 8900], ['lamp-3', 7200, 8900],
      ['lamp-3', 9700, 7600], ['lamp-3', 11200, 7600], ['lamp-3', 9700, 9700], ['lamp-3', 11200, 9700],
    ],
    cabinets: [
      ['Main bedroom wardrobe', { type: 'wardrobe', width: 1800 }, 11780, 3340, 180],
      ['Kitchen base cabinets', { type: 'base', width: 2600, doors: 3, drawers: 3 }, 6800, 10510, 180],
      ['Side kitchen cabinets', { type: 'base', width: 1700, doors: 2, drawers: 3 }, 5790, 9300, 270],
      ['Kitchen wall cabinets', { type: 'wall', width: 1700, doors: 4 }, 5655, 9300, 270, 1550],
    ],
  })

const officeFloor = (catalog: Catalog): Floor => {
  const desks: ItemRow[] = [2600, 5400, 8200].flatMap((x): ItemRow[] => [
    ['desk-1', x - 610, 2900], ['desk-1', x + 610, 2900], ['desk-1', x - 610, 3510, 180], ['desk-1', x + 610, 3510, 180],
    ['chair-2', x - 610, 2250], ['chair-2', x + 610, 2250], ['chair-2', x - 610, 4160, 180], ['chair-2', x + 610, 4160, 180],
  ])
  return buildFloor(catalog, 'Floor 5', {
    walls: [
      ['o-top', 0, 0, 14000, 0, 150],
      ['o-right', 14000, 0, 14000, 9500, 150],
      ['o-bottom', 0, 9500, 14000, 9500, 150],
      ['o-left', 0, 0, 0, 9500, 150],
      ['o-meet-top', 0, 6000, 4800, 6000, 100, 'new'],
      ['o-meet-right', 4800, 6000, 4800, 9500, 100, 'new'],
      ['o-pantry', 10600, 0, 10600, 3800, 100, 'new'],
    ],
    openings: [
      ['o-meet-top', 'door', 4000],
      ['o-meet-right', 'window', 1800, 2200, 1900, 300],
      ['o-bottom', 'door', 8500, 1600, 2300],
      ['o-top', 'window', 2600, 2200, 1600, 700],
      ['o-top', 'window', 7000, 2200, 1600, 700],
      ['o-left', 'window', 7700, 2000, 1600, 700],
      ['o-right', 'window', 5600, 2600, 1600, 700],
    ],
    rooms: [
      ['Shared office', 7500, 5000, 'flo-carpet', 'wal-white', 'cei-gyp'],
      ['Meeting room', 2400, 7700, 'flo-oak', 'wal-slat', 'cei-gyp'],
    ],
    items: [
      ...desks,
      ['table-3', 2400, 7750],
      ...[1500, 2400, 3300].flatMap((x): ItemRow[] => [['chair-2', x, 6900], ['chair-2', x, 8600, 180]]),
      ['tv-1', 130, 7750, 270],
      ['sofa-2', 11900, 8900, 180], ['arm-1', 13300, 7600, 90], ['table-2', 11900, 7700], ['rug-1', 11900, 7800],
      ['plant-1', 13400, 8900], ['plant-1', 500, 500], ['plant-1', 5400, 8900],
      ['fridge-1', 13500, 500],
      ['stool-1', 11600, 2300, 180], ['stool-1', 12300, 2300, 180], ['stool-1', 13000, 2300, 180],
    ],
    cabinets: [
      ['Pantry cabinet', { type: 'base', width: 2400, doors: 3, drawers: 2, finishId: 'fin-white' }, 11950, 395, 0],
      ['Pantry bar counter', { type: 'base', width: 2400, doors: 4, drawers: 0, height: 950, depth: 500, finishId: 'fin-oak' }, 12300, 1750, 0],
    ],
  })
}

const kitchenFloor = (catalog: Catalog): Floor =>
  buildFloor(catalog, 'Floor 1', {
    walls: [
      ['k-top', 0, 0, 5200, 0, 150],
      ['k-right', 5200, 0, 5200, 4200, 150],
      ['k-bottom', 0, 4200, 5200, 4200, 150],
      ['k-left', 0, 0, 0, 4200, 150],
    ],
    openings: [['k-bottom', 'door', 4200, 1200, 2300], ['k-top', 'window', 2600, 1400, 900, 1150]],
    rooms: [['Kitchen', 2600, 2100, 'flo-tile', 'wal-white', 'cei-wood']],
    items: [['fridge-1', 4750, 440], ['table-1', 2700, 3000], ['chair-1', 2200, 3600, 180], ['chair-1', 3200, 3600, 180], ['chair-1', 2200, 2400], ['chair-1', 3200, 2400], ['lamp-1', 2700, 3000]],
    cabinets: [
      ['Main kitchen cabinets', { type: 'base', width: 3600, doors: 5, drawers: 3 }, 2500, 390, 0],
      ['Upper left cabinet', { type: 'wall', width: 1500, doors: 3 }, 1000, 255, 0, 1550],
      ['Upper right cabinet', { type: 'wall', width: 900, doors: 2 }, 3850, 255, 0, 1550],
    ],
  })

const daysBefore = (now: string, days: number) => new Date(new Date(now).getTime() - days * 86_400_000).toISOString()

export function seedProjects(catalog: Catalog, now: string): Project[] {
  const make = (id: string, code: string, brief: Brief, design: Design, days: number): Project => ({
    ...brief, id, code, rates: seedSettings.rates, design, revisions: [], createdAt: daysBefore(now, days + 12), updatedAt: daysBefore(now, days),
  })
  const priced = (project: Project, design = project.design) => estimate(design, catalog, project.rates)

  let apartment = make('prj-apartemen', 'RR-004', {
    name: 'Senopati Apartment 12A', client: 'Rina Halim', location: 'Senopati, South Jakarta', type: 'Apartment', style: 'Japandi',
    needs: 'Two bedrooms, a study, a closed kitchen with a wide opening, dining for six.', targetBudget: 300_000_000,
  }, { floors: [apartmentFloor(catalog)] }, 0)
  // Revision 1 came before the workshop pieces of the study and the extra lighting.
  const first: Design = { floors: apartment.design.floors.map((f) => ({ ...f, items: f.items.filter((i) => i.assetId !== 'lamp-3' && i.assetId !== 'arm-1') })) }
  apartment = { ...addRevision(apartment, first, priced(apartment, first), 'First layout', 'rev-a1', daysBefore(now, 3)), design: apartment.design }
  apartment = decideRevision(sendRevision(apartment, 'rev-a1', daysBefore(now, 2)), 'rev-a1', false, 'Rina Halim', 'Add downlights in the kitchen and living room, and a reading chair in the study.', daysBefore(now, 1))

  let office = make('prj-kantor', 'RR-003', {
    name: 'Artha Digital Office', client: 'PT Artha Digital', location: 'Kuningan, South Jakarta', type: 'Office', style: 'Modern minimalist',
    needs: 'Twelve desks, one meeting room, an open pantry, a waiting area for guests.', targetBudget: 340_000_000,
  }, { floors: [officeFloor(catalog)] }, 2)
  office = sendRevision(addRevision(office, office.design, priced(office), 'First quotation', 'rev-o1', daysBefore(now, 2)), 'rev-o1', daysBefore(now, 2))

  let kitchen = make('prj-dapur', 'RR-002', {
    name: 'Cipete House Kitchen', client: 'Bima Santoso', location: 'Cipete, South Jakarta', type: 'House', style: 'Scandinavian',
    needs: 'Full kitchen, small dining table, wood pattern ceiling.', targetBudget: 95_000_000,
  }, { floors: [kitchenFloor(catalog)] }, 6)
  kitchen = decideRevision(sendRevision(addRevision(kitchen, kitchen.design, priced(kitchen), 'Final design', 'rev-k1', daysBefore(now, 8)), 'rev-k1', daysBefore(now, 7)), 'rev-k1', true, 'Bima Santoso', 'Approved, start production.', daysBefore(now, 6))

  const cafe = make('prj-kafe', 'RR-005', {
    name: 'Blok M Coffee Shop', client: 'Sari Wulandari', location: 'Blok M, South Jakarta', type: 'Restaurant', style: 'Industrial',
    needs: 'Coffee bar, 30 seats, cake display, one toilet.', targetBudget: 210_000_000,
  }, emptyDesign(), 1)
  return [apartment, office, kitchen, cafe]
}
