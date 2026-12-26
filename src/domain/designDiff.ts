import { blocksOf, blockSize } from './blocks'
import { OPENING_LABEL, wallLength, type Design, type Floor } from './design'
import { mepOf, tagOf } from './mep'
import { FIXTURES, SYSTEM_LABEL } from './mepCatalog'

export type ChangeKind = 'added' | 'removed' | 'changed'
export interface DesignChange {
  id: string
  floorId: string
  floor: string
  kind: ChangeKind
  label: string
  /** What differs on a changed part. Empty for added and removed parts. */
  detail: string
}

interface Part {
  id: string
  label: string
  /** The values a reader cares about, by name. Two parts are equal when all of them match. */
  facts: Record<string, string | number | null>
}

const mm = (n: number) => `${Math.round(n).toLocaleString('en-GB')} mm`
const round = (n: number) => Math.round(n)

function partsOf(floor: Floor): Part[] {
  const mep = mepOf(floor)
  const { plan } = floor
  return [
    { id: floor.id, label: floor.name, facts: { name: floor.name, height: mm(floor.height), plan: plan && [plan.imageId, round(plan.x), round(plan.y), round(plan.width * plan.mmPerPx)].join(' ') } },
    ...floor.walls.map((w) => ({ id: w.id, label: `Wall ${mm(wallLength(w))}`, facts: { position: [w.a.x, w.a.y, w.b.x, w.b.y].map(round).join(), thickness: mm(w.thickness), type: w.kind } })),
    ...floor.openings.map((o) => ({ id: o.id, label: `${OPENING_LABEL[o.type]} ${mm(o.width)}`, facts: { position: `${o.wallId} ${round(o.at)}`, size: `${round(o.width)} × ${round(o.height)}`, 'sill height': mm(o.sill), type: o.kind } })),
    ...floor.items.map((i) => ({ id: i.id, label: i.name, facts: { position: [i.x, i.y, i.elevation].map(round).join(), direction: `${round(i.rotation)}°`, size: [i.w, i.d, i.h].map(round).join(' × '), finish: i.finishId, model: i.assetId, 'cabinet contents': i.cabinet && JSON.stringify(i.cabinet) } })),
    ...floor.rooms.map((r) => ({ id: r.id, label: `Room ${r.name}`, facts: { name: r.name, floor: r.floorId, wall: r.wallId, ceiling: r.ceilingId } })),
    ...blocksOf(floor).map((b) => {
      const { x, y, w, d, h } = blockSize([b])
      return { id: b.id, label: b.name, facts: { position: [x, y, b.bottom].map(round).join(), size: [w, d, h].map(round).join(' × '), outline: JSON.stringify([b.outline, b.holes].map((r) => r.flat().map((p) => [round(p.x - x), round(p.y - y)]))), finish: b.materialId ?? b.color, price: b.rate && JSON.stringify(b.rate) } }
    }),
    ...mep.points.map((p) => ({ id: p.id, label: `${tagOf(mep, p)} ${FIXTURES[p.kind].label}`, facts: { position: `${round(p.x)},${round(p.y)}`, height: mm(p.height), power: p.rating ?? null } })),
    ...mep.runs.map((r) => ({ id: r.id, label: `${SYSTEM_LABEL[r.system]} line`, facts: { route: r.points.map((p) => `${round(p.x)},${round(p.y)}`).join(' '), height: mm(r.height), size: r.size, circuit: r.circuit } })),
  ]
}

/** Values that mean something on their own. For the others the reader only needs to know they differ. */
const READABLE = ['size', 'direction', 'thickness', 'height', 'sill height', 'name']

function detailOf(before: Part, after: Part): string {
  return Object.entries(after.facts)
    .filter(([name, value]) => before.facts[name] !== value)
    .map(([name, value]) => (READABLE.includes(name) && before.facts[name] && value ? `${name} ${before.facts[name]} to ${value}` : name === 'position' ? 'moved' : `${name} replaced`))
    .join(', ')
}

/** Every level, wall, opening, object, room finish and pipe that differs between two versions. */
export function diffDesigns(before: Design, after: Design): DesignChange[] {
  const floors = new Map([...before.floors, ...after.floors].map((f) => [f.id, f.name]))
  return [...floors].flatMap(([floorId, floor]) => {
    const at = (design: Design) => {
      const found = design.floors.find((f) => f.id === floorId)
      return new Map(found ? partsOf(found).map((p) => [p.id, p]) : [])
    }
    const [old, now] = [at(before), at(after)]
    const change = (part: Part, kind: ChangeKind, detail = ''): DesignChange => ({ id: part.id, floorId, floor, kind, label: part.label, detail })
    return [
      ...[...now.values()].flatMap((part) => {
        const was = old.get(part.id)
        if (!was) return [change(part, 'added')]
        const detail = detailOf(was, part)
        return detail ? [change(part, 'changed', detail)] : []
      }),
      ...[...old.values()].filter((part) => !now.has(part.id)).map((part) => change(part, 'removed')),
    ]
  })
}
