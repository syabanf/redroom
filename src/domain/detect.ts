import type { OpeningType } from './design'
import type { Point } from './geometry'

export interface DetectedWall {
  a: Point
  b: Point
  thickness: number
}

export interface DetectedOpening {
  /** Index into the detected walls. */
  wall: number
  type: OpeningType
  at: number
  width: number
}

export interface Detection {
  walls: DetectedWall[]
  openings: DetectedOpening[]
}

/** A straight axis-aligned bar of ink. `pos` is its middle across, `from` to `to` its extent along. */
interface Bar {
  pos: number
  from: number
  to: number
  thickness: number
}

const WALL = { min: 60, max: 350, shortest: 500 }
const GAP = { min: 550, max: 2600 }

/** Collects dark runs along one axis and merges runs on neighbouring rows into bars. All in pixels. */
function findBars(dark: Uint8Array, width: number, height: number, vertical: boolean, minLength: number): Bar[] {
  const [across, along] = vertical ? [width, height] : [height, width]
  const at = (row: number, i: number) => (vertical ? dark[i * width + row] : dark[row * width + i])
  const done: Bar[] = []
  let open: { from: number; to: number; first: number; last: number }[] = []
  const close = (bar: (typeof open)[number]) => done.push({ pos: (bar.first + bar.last + 1) / 2, from: bar.from, to: bar.to, thickness: bar.last - bar.first + 1 })
  for (let row = 0; row < across; row++) {
    const runs: { from: number; to: number }[] = []
    let start = -1
    for (let i = 0; i <= along; i++) {
      const ink = i < along && at(row, i) === 1
      if (ink && start < 0) start = i
      if (!ink && start >= 0) {
        if (i - start >= minLength) runs.push({ from: start, to: i })
        start = -1
      }
    }
    const next: typeof open = []
    for (const run of runs) {
      const match = open.find((o) => !next.includes(o) && Math.min(o.to, run.to) - Math.max(o.from, run.from) > 0.7 * Math.min(o.to - o.from, run.to - run.from) && Math.abs(o.to - o.from - (run.to - run.from)) < 0.4 * Math.max(o.to - o.from, run.to - run.from))
      if (match) {
        match.last = row
        match.from = Math.min(match.from, run.from)
        match.to = Math.max(match.to, run.to)
        next.push(match)
      } else next.push({ ...run, first: row, last: row })
    }
    open.filter((o) => !next.includes(o)).forEach(close)
    open = next
  }
  open.forEach(close)
  return done
}

/** Walls drawn as two thin lines: pairs of parallel strokes one wall thickness apart. */
function pairStrokes(strokes: Bar[]): Bar[] {
  const sorted = [...strokes].sort((a, b) => a.pos - b.pos)
  const used = new Set<Bar>()
  const walls: Bar[] = []
  for (const a of sorted) {
    if (used.has(a)) continue
    const partner = sorted.find((b) => {
      const gap = b.pos - a.pos
      const overlap = Math.min(a.to, b.to) - Math.max(a.from, b.from)
      return !used.has(b) && b !== a && gap >= WALL.min && gap <= WALL.max && overlap > 0.6 * Math.max(a.to - a.from, b.to - b.from)
    })
    if (!partner) continue
    used.add(a).add(partner)
    walls.push({ pos: (a.pos + partner.pos) / 2, from: Math.min(a.from, partner.from), to: Math.max(a.to, partner.to), thickness: partner.pos - a.pos })
  }
  return walls
}

/** Joins bars on one line. The gaps between them are door or window candidates. */
function joinCollinear(bars: Bar[]): { bar: Bar; gaps: { at: number; width: number }[] }[] {
  const groups: { bar: Bar; gaps: { at: number; width: number }[] }[] = []
  for (const bar of [...bars].sort((a, b) => a.from - b.from)) {
    const group = groups.find((g) => Math.abs(g.bar.pos - bar.pos) < Math.max(40, g.bar.thickness / 2) && bar.from - g.bar.to < GAP.max)
    if (!group) {
      groups.push({ bar: { ...bar }, gaps: [] })
      continue
    }
    const gap = bar.from - group.bar.to
    if (gap >= GAP.min) group.gaps.push({ at: group.bar.to + gap / 2, width: gap })
    group.bar.to = Math.max(group.bar.to, bar.to)
  }
  return groups
}

const snap = (value: number) => Math.round(value / 10) * 10

/**
 * Reads straight horizontal and vertical walls from a calibrated drawing. The result is a proposal:
 * the designer checks each wall before it enters the model. Slanted walls stay a manual job.
 */
export function detectWalls(pixels: { data: Uint8ClampedArray; width: number; height: number }, mmPerPx: number): Detection {
  const { data, width, height } = pixels
  const dark = new Uint8Array(width * height)
  /** Includes the pale lines that glass is often drawn with. */
  const inked = new Uint8Array(width * height)
  for (let i = 0; i < dark.length; i++) {
    const o = i * 4
    const alpha = data[o + 3]! / 255
    const luma = (0.299 * data[o]! + 0.587 * data[o + 1]! + 0.114 * data[o + 2]!) * alpha + 255 * (1 - alpha)
    dark[i] = luma < 120 ? 1 : 0
    inked[i] = luma < 210 ? 1 : 0
  }

  /** Glass is a line that runs through the gap along the wall. A doorway is empty there. */
  const glazed = (bar: Bar, gap: { at: number; width: number }, vertical: boolean) => {
    const px = (mm: number) => Math.round(mm / mmPerPx)
    const [from, to] = [px(gap.at - gap.width * 0.4), px(gap.at + gap.width * 0.4)]
    const [near, far] = [px(bar.pos - bar.thickness / 2), px(bar.pos + bar.thickness / 2)]
    let hits = 0
    for (let i = from; i < to; i++) {
      for (let row = near; row <= far; row++) {
        if (inked[vertical ? i * width + row : row * width + i] !== 1) continue
        hits++
        break
      }
    }
    return hits > (to - from) * 0.8
  }

  const read = (vertical: boolean) => {
    const bars = findBars(dark, width, height, vertical, Math.max(6, 250 / mmPerPx)).map((b) => ({
      pos: b.pos * mmPerPx, from: b.from * mmPerPx, to: b.to * mmPerPx, thickness: b.thickness * mmPerPx,
    }))
    const solid = bars.filter((b) => b.thickness >= WALL.min && b.thickness <= WALL.max && b.to - b.from > b.thickness * 1.5)
    const thin = bars.filter((b) => b.thickness < WALL.min)
    return joinCollinear(solid.length ? solid : pairStrokes(thin)).filter((g) => g.bar.to - g.bar.from >= WALL.shortest)
  }
  const horizontal = read(false)
  const verticals = read(true)

  // Ends reach the centre line of the wall they meet, so rooms close.
  const reach = (value: number, pos: number, others: typeof horizontal) => {
    const near = others
      .filter((o) => pos > o.bar.from - o.bar.thickness - 60 && pos < o.bar.to + o.bar.thickness + 60)
      .sort((a, b) => Math.abs(a.bar.pos - value) - Math.abs(b.bar.pos - value))[0]
    return near && Math.abs(near.bar.pos - value) < near.bar.thickness + 80 ? near.bar.pos : value
  }

  const walls: DetectedWall[] = []
  const openings: DetectedOpening[] = []
  for (const [groups, others, vertical] of [[horizontal, verticals, false], [verticals, horizontal, true]] as const) {
    for (const { bar, gaps } of groups) {
      const from = snap(reach(bar.from, bar.pos, others))
      const to = snap(reach(bar.to, bar.pos, others))
      const pos = snap(bar.pos)
      const wall = walls.push({
        a: vertical ? { x: pos, y: from } : { x: from, y: pos },
        b: vertical ? { x: pos, y: to } : { x: to, y: pos },
        thickness: Math.max(80, snap(bar.thickness)),
      }) - 1
      for (const gap of gaps) openings.push({ wall, type: glazed(bar, gap, vertical) ? 'window' : 'door', at: gap.at - from, width: snap(gap.width) })
    }
  }
  return { walls, openings }
}
