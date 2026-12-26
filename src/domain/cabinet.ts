import type { Material } from './catalog'

export type CabinetType = 'base' | 'wall' | 'tall' | 'wardrobe'
export type Board = 'ply15' | 'ply18' | 'mdf18'
export type Hinge = 'standard' | 'softclose'
export type Handle = 'bar' | 'knob' | 'none'

export interface CabinetSpec {
  type: CabinetType
  width: number
  height: number
  depth: number
  doors: number
  drawers: number
  /** Shelves per compartment. */
  shelves: number
  board: Board
  hinge: Hinge
  handle: Handle
  countertop: boolean
  finishId: string
  /** Open compartments beside each other when there are no doors. */
  sections?: number
  /** Height of the base under a standing unit. */
  plinth?: number
}

/** A custom piece the studio builds often. Placing it copies the spec, so later edits leave finished designs alone. */
export interface CabinetTemplate {
  id: string
  name: string
  spec: CabinetSpec
}

/** Prices the workshop charges for every custom piece. */
export interface Workshop {
  board: Record<Board, number>
  hinge: Record<Hinge, number>
  handle: Record<Handle, number>
  backPerM2: number
  edgingPerM: number
  slide: number
  countertopPerM: number
  hourlyRate: number
  waste: number
}

export type PartRole = 'carcass' | 'back' | 'shelf' | 'front' | 'drawer' | 'top' | 'plinth' | 'handle'

/** A solid in the cabinet, measured from its left, bottom, back corner. */
export interface CabinetBox {
  role: PartRole
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
}

export type Stock = 'carcass' | 'back'

export interface CutPart {
  name: string
  stock: Stock
  qty: number
  length: number
  width: number
  /** Length of edge banding on one piece. */
  edgeMm: number
}

export interface HardwareLine {
  name: string
  qty: number
  unit: string
  price: number
}

export interface CabinetBuild {
  boxes: CabinetBox[]
  parts: CutPart[]
  hardware: HardwareLine[]
  hours: number
  cost: { board: number; finish: number; edging: number; hardware: number; labor: number; material: number; total: number }
}

export const CABINET_LABEL: Record<CabinetType, string> = { base: 'Base cabinet', wall: 'Wall cabinet', tall: 'Tall cabinet', wardrobe: 'Wardrobe' }
export const BOARD: Record<Board, { label: string; thickness: number }> = {
  ply15: { label: 'Plywood 15 mm', thickness: 15 },
  ply18: { label: 'Plywood 18 mm', thickness: 18 },
  mdf18: { label: 'MDF 18 mm', thickness: 18 },
}
export const HINGE: Record<Hinge, { label: string }> = {
  standard: { label: 'Standard cup hinge' },
  softclose: { label: 'Soft-close hinge' },
}
export const HANDLE: Record<Handle, { label: string }> = {
  bar: { label: 'Bar handle' },
  knob: { label: 'Knob' },
  none: { label: 'No handle (push to open)' },
}

export const SHEET = { length: 2440, width: 1220, kerf: 4 }
export const WORKSHOP_DEFAULT: Workshop = {
  board: { ply15: 92_000, ply18: 112_000, mdf18: 78_000 },
  hinge: { standard: 14_000, softclose: 38_000 },
  handle: { bar: 45_000, knob: 22_000, none: 28_000 },
  backPerM2: 48_000,
  edgingPerM: 6_500,
  slide: 95_000,
  countertopPerM: 1_350_000,
  hourlyRate: 65_000,
  waste: 0.15,
}
const BACK_THICKNESS = 6
export const PLINTH = 100
const TOP = 20
const GAP = 3

export const CABINET_DEFAULT: Record<CabinetType, CabinetSpec> = {
  base: { type: 'base', width: 1800, height: 860, depth: 600, doors: 2, drawers: 3, shelves: 1, board: 'ply18', hinge: 'softclose', handle: 'bar', countertop: true, finishId: 'fin-oak' },
  wall: { type: 'wall', width: 1800, height: 720, depth: 350, doors: 4, drawers: 0, shelves: 1, board: 'ply15', hinge: 'softclose', handle: 'none', countertop: false, finishId: 'fin-white' },
  tall: { type: 'tall', width: 600, height: 2200, depth: 600, doors: 1, drawers: 0, shelves: 4, board: 'ply18', hinge: 'softclose', handle: 'bar', countertop: false, finishId: 'fin-oak' },
  wardrobe: { type: 'wardrobe', width: 1800, height: 2400, depth: 600, doors: 3, drawers: 3, shelves: 3, board: 'ply18', hinge: 'softclose', handle: 'bar', countertop: false, finishId: 'fin-walnut' },
}

const LIMIT = { width: [300, 6000], height: [300, 3000], depth: [200, 900], doors: [0, 12], drawers: [0, 8], shelves: [0, 10], sections: [0, 8], plinth: [0, 300] } as const

/** Names what the workshop cannot build, or returns null. */
export function cabinetProblem(spec: CabinetSpec): string | null {
  const names = { width: 'Length', height: 'Height', depth: 'Depth', doors: 'Number of doors', drawers: 'Number of drawers', shelves: 'Number of shelves', sections: 'Open columns', plinth: 'Plinth height' }
  for (const key of ['width', 'height', 'depth', 'doors', 'drawers', 'shelves', 'sections', 'plinth'] as const) {
    const [min, max] = LIMIT[key]
    const value = spec[key] ?? min
    if (!Number.isFinite(value) || value < min || value > max) return `${names[key]} must be ${min} to ${max}.`
  }
  const column = spec.width / columnsOf(spec)
  if (columnsOf(spec) > 1 && column < 250) return `Each column is only ${Math.round(column)} mm wide. Remove doors, drawers or columns, or widen the cabinet (minimum 250 mm).`
  const { body } = heightsOf(spec)
  if (body < 180) return `The cabinet body is only ${Math.round(body)} mm high. Lower the plinth or add height (minimum 180 mm).`
  if (spec.doors > 0 && column > 700) return `A ${Math.round(column)} mm door is over the 700 mm hinge limit. Add doors.`
  const open = !spec.doors && (spec.sections || !spec.drawers)
  if (open && spec.shelves > 0 && column > 1200) return `A ${Math.round(column)} mm shelf will sag. Add open columns (maximum 1,200 mm per column).`
  if (spec.drawers > 0 && body / spec.drawers < 100) return 'The drawers are too shallow. Use fewer drawers.'
  return null
}

/** What the plinth, the body and the countertop each take of the full height. */
function heightsOf(spec: CabinetSpec) {
  const plinth = spec.type === 'wall' ? 0 : (spec.plinth ?? PLINTH)
  const top = spec.countertop ? TOP : 0
  return { plinth, top, body: spec.height - plinth - top }
}
const columnsOf = (spec: CabinetSpec) => Math.max(1, (spec.doors || spec.sections || 0) + (spec.drawers > 0 ? 1 : 0))
const hingesPerDoor = (height: number) => (height > 2000 ? 5 : height > 1600 ? 4 : height > 900 ? 3 : 2)

/**
 * One rule set turns the spec into solids for the 3D view, a cut list and a cost,
 * so the model on screen and the boards in the workshop never disagree.
 */
export function buildCabinet(spec: CabinetSpec, finish: Pick<Material, 'pricePerM2'> | undefined, workshop: Workshop = WORKSHOP_DEFAULT): CabinetBuild {
  const t = BOARD[spec.board].thickness
  const { width: W, depth: D } = spec
  const { plinth, top, body: bodyH } = heightsOf(spec)
  const bodyD = D - t - GAP
  const boxes: CabinetBox[] = []
  const parts = new Map<string, CutPart>()
  const cut = (name: string, stock: Stock, length: number, width: number, edgeMm: number, qty = 1) => {
    const [long, short] = [Math.max(length, width), Math.min(length, width)]
    // A panel larger than one sheet comes as equal pieces, joined on site.
    const [along, across] = [Math.ceil(long / SHEET.length), Math.ceil(short / SHEET.width)]
    const [l, w] = [Math.round(Math.max(long / along, short / across)), Math.round(Math.min(long / along, short / across))]
    const key = `${name}|${l}|${w}`
    const pieces = qty * along * across
    const part = parts.get(key)
    if (part) part.qty += pieces
    else parts.set(key, { name, stock, qty: pieces, length: l, width: w, edgeMm: Math.round(edgeMm / along) })
  }

  const columns = columnsOf(spec)
  const columnW = W / columns
  const drawerColumns = spec.drawers > 0 ? 1 : 0

  for (const x of [0, W - t]) boxes.push({ role: 'carcass', x, y: plinth, z: 0, w: t, h: bodyH, d: bodyD })
  cut('Side panel', 'carcass', bodyH, bodyD, bodyH, 2)
  for (const y of [plinth, plinth + bodyH - t]) boxes.push({ role: 'carcass', x: t, y, z: 0, w: W - 2 * t, h: t, d: bodyD })
  cut('Top and bottom panel', 'carcass', W - 2 * t, bodyD, W - 2 * t, 2)
  boxes.push({ role: 'back', x: t, y: plinth + t, z: 0, w: W - 2 * t, h: bodyH - 2 * t, d: BACK_THICKNESS })
  cut('Back panel', 'back', W - 2 * t, bodyH - 2 * t, 0)
  if (plinth) {
    boxes.push({ role: 'plinth', x: 0, y: 0, z: 0, w: W, h: plinth, d: bodyD - 50 })
    cut('Plinth', 'carcass', W, plinth, W)
  }
  if (top) boxes.push({ role: 'top', x: -10, y: spec.height - top, z: 0, w: W + 20, h: top, d: D + 20 })

  // Compartments: the drawer stack alone, then pairs of doors or single open columns.
  const dividers = [0]
  if (drawerColumns) dividers.push(1)
  const span = spec.doors ? 2 : 1
  for (let c = drawerColumns + span; c < columns; c += span) dividers.push(c)
  dividers.push(columns)
  for (let i = 0; i + 1 < dividers.length; i++) {
    const [from, to] = [dividers[i]!, dividers[i + 1]!]
    if (to === from) continue
    const x0 = from === 0 ? t : from * columnW + t / 2
    const x1 = to === columns ? W - t : to * columnW - t / 2
    if (to !== columns) {
      boxes.push({ role: 'carcass', x: x1, y: plinth + t, z: BACK_THICKNESS, w: t, h: bodyH - 2 * t, d: bodyD - BACK_THICKNESS })
      cut('Divider', 'carcass', bodyH - 2 * t, bodyD - BACK_THICKNESS, bodyH - 2 * t)
    }
    if (drawerColumns && i === 0) continue
    for (let s = 1; s <= spec.shelves; s++) {
      boxes.push({ role: 'shelf', x: x0, y: plinth + (bodyH * s) / (spec.shelves + 1) - t / 2, z: BACK_THICKNESS, w: x1 - x0, h: t, d: bodyD - 20 - BACK_THICKNESS })
      cut('Shelf', 'carcass', x1 - x0 - 2, bodyD - 20 - BACK_THICKNESS, x1 - x0)
    }
  }

  const frontZ = bodyD + GAP
  const handle = (x: number, y: number, w: number, h: number) => {
    if (spec.handle !== 'none') boxes.push({ role: 'handle', x, y, z: frontZ + t, w, h, d: 25 })
  }
  if (drawerColumns) {
    const frontH = bodyH / spec.drawers
    const [fw, fh] = [columnW - GAP, frontH - GAP]
    const boxW = columnW - 2 * t - 26
    const boxH = Math.min(180, frontH - 40)
    const boxD = Math.floor((bodyD - 30) / 50) * 50
    for (let i = 0; i < spec.drawers; i++) {
      const y = plinth + i * frontH + GAP / 2
      boxes.push({ role: 'front', x: GAP / 2, y, z: frontZ, w: fw, h: fh, d: t })
      cut('Drawer front', 'carcass', fw, fh, 2 * (fw + fh))
      cut('Drawer side', 'carcass', boxD, boxH, boxD, 2)
      cut('Drawer front and back', 'carcass', boxW - 2 * t, boxH, boxW, 2)
      cut('Drawer bottom', 'back', boxD, boxW, 0)
      if (spec.handle === 'bar') handle(columnW / 2 - 80, y + fh - 45, 160, 12)
      else handle(columnW / 2 - 12, y + fh / 2 - 12, 24, 24)
    }
  }
  for (let i = 0; i < spec.doors; i++) {
    const x = (i + drawerColumns) * columnW + GAP / 2
    const [fw, fh] = [columnW - GAP, bodyH - GAP]
    boxes.push({ role: 'front', x, y: plinth + GAP / 2, z: frontZ, w: fw, h: fh, d: t })
    cut('Door', 'carcass', fh, fw, 2 * (fw + fh))
    // Doors open in pairs, so handles meet in the middle.
    const hx = i % 2 === 0 ? x + fw - 45 : x + 30
    const hy = spec.type === 'wall' ? plinth + 40 : spec.type === 'base' ? plinth + bodyH - 220 : plinth + bodyH / 2 - 80
    if (spec.handle === 'bar') handle(hx, hy, 12, 160)
    else handle(hx - 6, hy + 60, 24, 24)
  }

  const list = [...parts.values()]
  const area = (stock: Stock) => list.filter((p) => p.stock === stock).reduce((sum, p) => sum + (p.qty * p.length * p.width) / 1e6, 0)
  const carcassM2 = area('carcass')
  const faceM2 = boxes.reduce((sum, b) => {
    if (b.role === 'front') return sum + (b.w * b.h) / 1e6
    return b.role === 'plinth' ? sum + (b.w * b.h) / 1e6 : sum
  }, (2 * bodyH * bodyD) / 1e6)
  const edgeM = list.reduce((sum, p) => sum + (p.qty * p.edgeMm) / 1000, 0)

  const hardware: HardwareLine[] = []
  if (spec.doors) hardware.push({ name: HINGE[spec.hinge].label, qty: spec.doors * hingesPerDoor(bodyH), unit: 'pcs', price: workshop.hinge[spec.hinge] })
  if (spec.drawers) hardware.push({ name: 'Full-extension drawer slide', qty: spec.drawers, unit: 'set', price: workshop.slide })
  if (spec.doors + spec.drawers) hardware.push({ name: HANDLE[spec.handle].label, qty: spec.doors + spec.drawers, unit: 'pcs', price: workshop.handle[spec.handle] })
  if (spec.type === 'wall') hardware.push({ name: 'Wall bracket', qty: Math.ceil(W / 900) * 2, unit: 'pcs', price: 24_000 })
  else hardware.push({ name: 'Adjustable foot', qty: Math.ceil(W / 900) * 2 + 2, unit: 'pcs', price: 9_500 })
  if (spec.type === 'wardrobe') hardware.push({ name: 'Hanging rail', qty: Math.max(1, Math.ceil(spec.doors / 2)), unit: 'pcs', price: 65_000 })
  if (spec.countertop) hardware.push({ name: 'Solid surface countertop', qty: W / 1000, unit: 'm', price: workshop.countertopPerM })

  const pieces = list.reduce((sum, p) => sum + p.qty, 0)
  const hours = Math.round((2 + pieces * 0.22 + edgeM * 0.05 + faceM2 * 0.6 + (spec.doors + spec.drawers) * 0.5) * 2) / 2
  const board = Math.round((carcassM2 * workshop.board[spec.board] + area('back') * workshop.backPerM2) * (1 + workshop.waste))
  const finishCost = Math.round(faceM2 * (finish?.pricePerM2 ?? 0) * (1 + workshop.waste))
  const edging = Math.round(edgeM * workshop.edgingPerM)
  const hardwareCost = Math.round(hardware.reduce((sum, h) => sum + h.qty * h.price, 0))
  const labor = Math.round(hours * workshop.hourlyRate)
  const material = board + finishCost + edging + hardwareCost
  return { boxes, parts: list, hardware, hours, cost: { board, finish: finishCost, edging, hardware: hardwareCost, labor, material, total: material + labor } }
}

export interface SheetPiece {
  label: string
  x: number
  y: number
  length: number
  width: number
}

export interface SheetLayout {
  pieces: SheetPiece[]
  /** Share of the sheet that becomes parts. */
  used: number
}

/** Lays pieces on standard sheets in rows, tallest first. Pieces too big for a sheet come back in `oversize`. */
export function nestParts(parts: readonly { name: string; qty: number; length: number; width: number }[]): { sheets: SheetLayout[]; oversize: string[] } {
  const oversize: string[] = []
  const pieces = parts
    .flatMap((p) => {
      if (p.length > SHEET.length || p.width > SHEET.width) {
        oversize.push(`${p.name} ${p.length} × ${p.width}`)
        return []
      }
      return Array.from({ length: p.qty }, () => ({ label: p.name, length: p.length, width: p.width }))
    })
    .sort((a, b) => b.width - a.width || b.length - a.length)
  const sheets: { pieces: SheetPiece[]; rows: { y: number; height: number; x: number }[]; bottom: number }[] = []
  for (const piece of pieces) {
    let placed = false
    for (const sheet of sheets) {
      let row = sheet.rows.find((r) => piece.width <= r.height && r.x + piece.length <= SHEET.length)
      if (!row && sheet.bottom + piece.width <= SHEET.width) {
        row = { y: sheet.bottom, height: piece.width, x: 0 }
        sheet.rows.push(row)
        sheet.bottom += piece.width + SHEET.kerf
      }
      if (!row) continue
      sheet.pieces.push({ ...piece, x: row.x, y: row.y })
      row.x += piece.length + SHEET.kerf
      placed = true
      break
    }
    if (!placed) {
      sheets.push({
        pieces: [{ ...piece, x: 0, y: 0 }],
        rows: [{ y: 0, height: piece.width, x: piece.length + SHEET.kerf }],
        bottom: piece.width + SHEET.kerf,
      })
    }
  }
  const sheetArea = SHEET.length * SHEET.width
  return { sheets: sheets.map((s) => ({ pieces: s.pieces, used: s.pieces.reduce((sum, p) => sum + p.length * p.width, 0) / sheetArea })), oversize }
}
