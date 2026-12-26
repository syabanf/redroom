import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import * as THREE from 'three'
import { meters } from '@/lib/format'
import { arrayParts, blocksOf, blockSize, circle, faceNormal, gap3, isOutline, moveParts, newBlock, offsetFace, panel, parseEntry, pushFace, pushWall, rectangle, sideAt, snapPoints, turnParts, withGroups, type Block, type Face, type SnapKind } from '@/domain/blocks'
import type { Target } from '@/domain/detail'
import type { Floor } from '@/domain/design'
import { add, distance, project, scale, unit, type Point, type Point3 } from '@/domain/geometry'
import { newId } from '@/lib/id'
import type { Mark } from './Inspecting'
import { OVERLAY } from './LineStyle'
import { clearReadout, onEntry, report } from './measureBox'
import { planeOfCut, type Cut } from './cut'

export type ModelTool = 'select' | 'line' | 'rectangle' | 'circle' | 'push' | 'offset' | 'move' | 'rotate' | 'measure' | 'paint' | 'erase'

export interface Modeling {
  tool: ModelTool
  /** The floor as it was before the running step. */
  saved: Floor
  /** Selected blocks and furniture. Move and Rotate take these along. */
  ids: readonly string[]
  /** Move and Rotate leave the original behind. */
  copy: boolean
  toggleCopy: () => void
  preview: (floor: Floor | null) => void
  commit: (label: string, edit: (floor: Floor) => Floor) => void
  select: (ids: readonly string[]) => void
  paint: (target: Target) => void
  erase: (id: string) => void
  leave: () => void
  fail: (message: string) => void
}

const AXES = { x: '#d10f10', y: '#15803d', z: '#2f6db5' }
const AXIS_NAME = { x: 'red', y: 'green', z: 'blue' }
type Axis = keyof typeof AXES
const AXIS_LIST: readonly Axis[] = ['x', 'y', 'z']
const SNAP_COLOR: Record<SnapKind, string> = { Endpoint: '#15803d', Midpoint: '#2f6db5', Center: '#a3171d' }
/** Screen pixels within which the pointer jumps to a point or an axis. */
const REACH = 11
const STEP = 10
const PANEL = 10
const round = (n: number, step = STEP) => Math.round(n / step) * step
const mm = (n: number) => `${Math.round(Math.abs(n)).toLocaleString('en-GB')} mm`
const along = (a: Point3, axis: Point3, k: number): Point3 => ({ x: a.x + axis.x * k, y: a.y + axis.y * k, z: a.z + axis.z * k })
const minus = (a: Point3, b: Point3): Point3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const inner = (a: Point3, b: Point3) => a.x * b.x + a.y * b.y + a.z * b.z

type Step =
  | { tool: 'line'; points: Point[]; z: number }
  | { tool: 'rectangle'; from: Point3; wall: { along: Point; out: Point } | null }
  | { tool: 'circle'; from: Point3 }
  | { tool: 'push'; what: { block: string; face: Face } | { wall: string } | { ceiling: true }; from: Point3; normal: Point3 }
  | { tool: 'offset'; block: Block }
  | { tool: 'move'; ids: string[]; from: Point3 }
  | { tool: 'rotate'; ids: string[]; center: Point; z: number; from: number }
  | { tool: 'measure'; from: Point3 }

interface Hit {
  at: Point3
  /** Points out of the surface, towards the viewer. */
  normal: Point3
  mark: Mark | null
  distance: number
}
interface Aim {
  at: Point3
  note: string
  color: string | null
  axis: Axis | null
}
interface Drawing {
  lines: Point3[][]
  aim: Aim | null
  guide: [Point3, Point3, string] | null
}
/** What a step would do if it ended now. */
interface Outcome {
  value: string
  lines?: Point3[][]
  label?: string
  /** Runs on the saved floor. */
  edit?: (floor: Floor) => Floor
  /** Shown in the model itself while the pointer moves. */
  live?: boolean
}

/** The drawing and editing tools of the 3D view. A click sets a point, a drag still turns the camera. */
export function Modeler({ model, base, modeling, cut, hiddenBlocks, hiddenWalls }: { model: RefObject<THREE.Group | null>; base: number; modeling: Modeling; cut: Cut | null; hiddenBlocks: boolean; hiddenWalls: boolean }) {
  const { gl, camera, invalidate } = useThree()
  const step = useRef<Step | null>(null)
  const lock = useRef<Axis | null>(null)
  const pointer = useRef<{ x: number; y: number } | null>(null)
  /** The last copy, which "x4" or "/4" turns into a row. */
  const copied = useRef<{ ids: string[]; by: Point3 } | null>(null)
  const [drawing, setDrawing] = useState<Drawing>({ lines: [], aim: null, guide: null })
  const { saved, tool } = modeling
  const snaps = useMemo(() => snapPoints(saved, { blocks: !hiddenBlocks, walls: !hiddenWalls }), [saved, hiddenBlocks, hiddenWalls])

  const world = (p: Point3) => new THREE.Vector3(p.x / 1000, base + p.z / 1000, p.y / 1000)
  const level = (v: THREE.Vector3): Point3 => ({ x: v.x * 1000, y: v.z * 1000, z: (v.y - base) * 1000 })
  const rayAt = (x: number, y: number) => {
    const box = gl.domElement.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), camera)
    return ray
  }
  const onScreen = (p: Point3) => {
    const box = gl.domElement.getBoundingClientRect()
    const v = world(p).project(camera)
    return { x: box.left + ((v.x + 1) / 2) * box.width, y: box.top + ((1 - v.y) / 2) * box.height }
  }

  /** The nearest visible surface of the open level. */
  const hitAt = (ray: THREE.Raycaster, without: readonly string[] = []): Hit | null => {
    const plane = cut && planeOfCut(cut)
    for (const hit of ray.intersectObject(model.current!, true)) {
      if (!hit.face || (plane && plane.distanceToPoint(hit.point) < 0)) continue
      let mark: Mark | null = null
      let open = false
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
        if (o.userData.helper) break
        mark ??= (o.userData.mark as Mark | undefined) ?? null
        open ||= o.userData.level === saved.id
      }
      if (!open || (mark && without.includes(mark.id))) continue
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      if (n.dot(ray.ray.direction) > 0) n.negate()
      return { at: level(hit.point), normal: { x: n.x, y: n.z, z: n.y }, mark, distance: hit.distance }
    }
    return null
  }
  const onPlane = (ray: THREE.Raycaster, at: Point3, normal: Point3): Point3 | null => {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(normal.x, normal.z, normal.y), world(at))
    const hit = ray.ray.intersectPlane(plane, new THREE.Vector3())
    return hit && level(hit)
  }
  /** Position along a line that lies closest to the pointer ray. */
  const onLine = (ray: THREE.Raycaster, from: Point3, axis: Point3): number => {
    const [o, d] = [level(ray.ray.origin), { x: ray.ray.direction.x, y: ray.ray.direction.z, z: ray.ray.direction.y }]
    const w = minus(from, o)
    const b = inner(axis, d)
    const flat = 1 - b * b
    return Math.abs(flat) < 1e-4 ? 0 : (b * inner(d, w) - inner(axis, w)) / flat
  }
  const nearSnap = (x: number, y: number, ray: THREE.Raycaster, hit: Hit | null, without: readonly string[] = []) => {
    let best: { at: Point3; kind: SnapKind } | null = null
    let gap = REACH
    for (const s of snaps) {
      if (without.includes(s.part)) continue
      const p = onScreen(s.at)
      const d = Math.hypot(p.x - x, p.y - y)
      if (d >= gap) continue
      // A corner behind a wall is out of sight.
      if (hit && world(s.at).sub(ray.ray.origin).dot(ray.ray.direction) > hit.distance + 0.12) continue
      ;[best, gap] = [s, d]
    }
    return best
  }

  /** The point the pointer means: a locked axis, then a corner, then an axis through `from`, then a surface. `z` keeps it on one height. */
  const aimAt = (x: number, y: number, from: Point3 | null, options: { z?: number; without?: readonly string[] } = {}): (Aim & { hit: Hit | null }) | null => {
    const ray = rayAt(x, y)
    const hit = hitAt(ray, options.without)
    const { z } = options
    const direction = (axis: Axis): Point3 => ({ x: 0, y: 0, z: 0, [axis]: 1 })
    const snap = nearSnap(x, y, ray, hit, options.without)
    if (from && lock.current) {
      const axis = lock.current
      const k = snap ? snap.at[axis] - from[axis] : round(onLine(ray, from, direction(axis)))
      return { at: along(from, direction(axis), k), note: `Locked to the ${AXIS_NAME[axis]} axis`, color: AXES[axis], axis, hit }
    }
    if (snap) return { at: z === undefined ? snap.at : { ...snap.at, z }, note: snap.kind, color: SNAP_COLOR[snap.kind], axis: null, hit }
    if (from) {
      const origin = onScreen(from)
      for (const axis of AXIS_LIST) {
        if (axis === 'z' && z !== undefined) continue
        const far = onScreen(along(from, direction(axis), 1000))
        const reach = distance(origin, far)
        // Seen end-on, an axis is a dot that would catch everything around it.
        if (reach < 12 || distance(origin, { x, y }) < 2 * REACH) continue
        const d = unit(origin, far)
        if (Math.abs((x - origin.x) * d.y - (y - origin.y) * d.x) > REACH * 0.6) continue
        return { at: along(from, direction(axis), round(onLine(ray, from, direction(axis)))), note: `On the ${AXIS_NAME[axis]} axis`, color: AXES[axis], axis, hit }
      }
    }
    const flat = z ?? (from ? from.z : 0)
    const surface = z === undefined && hit && !from ? hit.at : null
    const p = surface ?? onPlane(ray, { x: 0, y: 0, z: flat }, { x: 0, y: 0, z: 1 })
    return p && { at: { x: round(p.x), y: round(p.y), z: surface ? Math.round(p.z) : flat }, note: hit && surface ? 'On face' : '', color: null, axis: null, hit }
  }

  /** What to work on when the pointer is on something and nothing is selected. */
  const partsAt = (hit: Hit | null): string[] => {
    const id = hit?.mark?.id
    if (!id || (hit.mark!.type !== 'block' && hit.mark!.type !== 'item')) return []
    if (modeling.ids.includes(id)) return [...modeling.ids]
    return hit.mark!.type === 'block' ? withGroups(saved, [id]) : [id]
  }
  const angleOf = (center: Point, p: Point) => (Math.atan2(p.y - center.y, p.x - center.x) * 180) / Math.PI

  /** Result of the running step with the pointer at `x, y`, or with a typed size. */
  const outcome = (s: Step, x: number, y: number, entry: ReturnType<typeof parseEntry> = null): (Outcome & { aim: Aim | null }) | null => {
    const ray = rayAt(x, y)
    const length = entry?.kind === 'length' ? entry.value : null
    const ring = (points: readonly Point[], z: number): Point3[] => [...points, points[0]!].map((p) => ({ ...p, z }))
    const draw = (outline: Point[], bottom: number, round = false) => (f: Floor): Floor => ({ ...f, blocks: [...blocksOf(f), newBlock(outline, bottom, round)] })
    if (s.tool === 'line') {
      const last = { ...s.points.at(-1)!, z: s.z }
      const aim = aimAt(x, y, last, { z: s.z })
      if (!aim) return null
      if (length !== null) aim.at = { ...add(last, scale(unit(last, aim.at), length)), z: s.z }
      return { aim, value: mm(distance(last, aim.at)), lines: [[...s.points, aim.at].map((p) => ({ ...p, z: s.z }))] }
    }
    if (s.tool === 'rectangle' && s.wall) {
      const { along: d, out } = s.wall
      const p = onPlane(ray, s.from, { ...out, z: 0 })
      const snap = nearSnap(x, y, ray, hitAt(ray))
      const at = snap?.at ?? p
      if (!at) return null
      const from = s.from
      const raw = { w: (at.x - from.x) * d.x + (at.y - from.y) * d.y, h: at.z - from.z }
      const sized = entry?.kind === 'size' ? { w: Math.sign(raw.w || 1) * entry.a, h: Math.sign(raw.h || 1) * entry.b } : { w: snap ? raw.w : round(raw.w), h: snap ? raw.h : round(raw.h) }
      const [w, h] = [sized.w, Math.max(-from.z, sized.h)]
      const far = add(from, scale(d, w))
      const [low, high] = [Math.min(from.z, from.z + h), Math.max(from.z, from.z + h)]
      const corners = [{ ...from, z: low }, { ...far, z: low }, { ...far, z: high }, { ...from, z: high }]
      const big = Math.abs(w) > 1 && high - low > 1
      return { aim: { at: { ...far, z: from.z + h }, note: snap?.kind ?? 'On face', color: snap ? SNAP_COLOR[snap.kind] : null, axis: null }, value: `${mm(w)} × ${mm(h)}`, lines: [[...corners, corners[0]!]], label: 'Panel drawn',
        edit: big ? (f) => ({ ...f, blocks: [...blocksOf(f), { ...newBlock(panel(from, far, out, PANEL), low), name: 'Panel', height: high - low }] }) : undefined }
    }
    if (s.tool === 'rectangle') {
      // Axes would flatten a rectangle, so only corners and the grid count here.
      const aim = aimAt(x, y, null, { z: s.from.z })
      if (!aim) return null
      if (entry?.kind === 'size') aim.at = { x: s.from.x + (aim.at.x < s.from.x ? -1 : 1) * entry.a, y: s.from.y + (aim.at.y < s.from.y ? -1 : 1) * entry.b, z: s.from.z }
      const outline = rectangle(s.from, aim.at)
      return { aim, value: `${mm(aim.at.x - s.from.x)} × ${mm(aim.at.y - s.from.y)}`, lines: [ring(outline, s.from.z)], label: 'Rectangle drawn', edit: isOutline(outline) ? draw(outline, s.from.z) : undefined }
    }
    if (s.tool === 'circle') {
      const aim = aimAt(x, y, s.from, { z: s.from.z })
      if (!aim) return null
      const radius = Math.abs(length ?? distance(s.from, aim.at))
      return { aim, value: `Radius ${mm(radius)}`, lines: [ring(circle(s.from, Math.max(1, radius)), s.from.z)], label: 'Circle drawn', edit: radius >= STEP ? draw(circle(s.from, radius), s.from.z, true) : undefined }
    }
    if (s.tool === 'push') {
      const own = 'block' in s.what ? [s.what.block] : 'wall' in s.what ? [s.what.wall] : []
      const near = nearSnap(x, y, ray, hitAt(ray, own), own)
      // Points level with the face, such as the shape a face was drawn on, would hold it in place.
      const snap = near && Math.abs(inner(minus(near.at, s.from), s.normal)) >= 1 ? near : null
      const free = snap ? inner(minus(snap.at, s.from), s.normal) : round(onLine(ray, s.from, s.normal))
      // A plain number follows the pointer. A minus always pushes in.
      const by = length === null ? free : length < 0 || free >= 0 ? length : -length
      const { what } = s
      const edit = (f: Floor): Floor => {
        if ('block' in what) return pushFace(f, what.block, what.face, by)
        if ('wall' in what) return pushWall(f, what.wall, s.normal, by)
        const height = f.height + by
        if (height < 2000 || height > 8000) throw new Error('A ceiling sits between 2,000 and 8,000 mm.')
        return { ...f, height }
      }
      return { aim: snap && { at: snap.at, note: snap.kind, color: SNAP_COLOR[snap.kind], axis: null }, value: `${by < 0 ? '−' : ''}${mm(by)}`, live: true, label: 'block' in what ? 'Shape pulled' : 'wall' in what ? 'Wall moved' : 'Ceiling height changed', edit: by === 0 ? undefined : edit }
    }
    if (s.tool === 'offset') {
      const top = s.block.bottom + s.block.height
      const p = onPlane(ray, { x: 0, y: 0, z: top }, { x: 0, y: 0, z: 1 })
      if (!p) return null
      const { outline } = s.block
      const by = length ?? round(Math.min(...outline.map((a, i) => project(p, a, outline[(i + 1) % outline.length]!).distance)))
      if (by <= 0) return { aim: null, value: mm(0) }
      const face = offsetFace(s.block, by)
      return { aim: null, value: mm(by), lines: [ring(face.outline, top)], label: 'Face offset', edit: (f) => ({ ...f, blocks: [...blocksOf(f), face] }) }
    }
    if (s.tool === 'move') {
      const aim = aimAt(x, y, s.from, { without: s.ids })
      if (!aim) return null
      const size = gap3(s.from, aim.at)
      if (length !== null && size > 0) aim.at = along(s.from, minus(aim.at, s.from), length / size)
      const by = minus(aim.at, s.from)
      return { aim, value: mm(gap3(s.from, aim.at)), live: true, label: modeling.copy ? 'Shape copied' : 'Shape moved', lines: [[s.from, aim.at]], edit: gap3(s.from, aim.at) < 1 ? undefined : (f) => moveParts(f, s.ids, by, modeling.copy).floor }
    }
    if (s.tool === 'rotate') {
      const p = onPlane(ray, { x: 0, y: 0, z: s.z }, { x: 0, y: 0, z: 1 })
      if (!p) return null
      const raw = ((angleOf(s.center, p) - s.from + 540) % 360) - 180
      const degrees = length ?? round(raw, 15)
      return { aim: null, value: `${Math.round(degrees * 10) / 10}°`, live: true, label: modeling.copy ? 'Turned copy made' : 'Shape rotated', lines: [[{ ...s.center, z: s.z }, { ...p, z: s.z }]], edit: degrees === 0 ? undefined : (f) => turnParts(f, s.ids, s.center, degrees, modeling.copy).floor }
    }
    const aim = aimAt(x, y, s.from)
    if (!aim) return null
    const [a, b] = [s.from, aim.at]
    return { aim, value: mm(gap3(a, b)), lines: [[a, b]], label: 'Dimension added', edit: gap3(a, b) < 1 ? undefined : (f) => ({ ...f, measurements: [...(f.measurements ?? []), { id: newId('dim'), a, b }] }) }
  }

  const message = (error: unknown) => (error instanceof Error ? error.message : 'This step can’t be done here.')
  const show = (next: Drawing) => {
    setDrawing(next)
    invalidate()
  }
  const reset = () => {
    step.current = null
    lock.current = null
    modeling.preview(null)
    clearReadout()
    show({ lines: [], aim: null, guide: null })
  }

  const hover = (x: number, y: number) => {
    pointer.current = { x, y }
    const s = step.current
    if (!s) {
      const drawn = ['line', 'rectangle', 'circle', 'move', 'measure'].includes(tool)
      const aim = drawn ? aimAt(x, y, null) : null
      report({ value: '', note: aim?.note ?? '', problem: false })
      return show({ lines: [], aim, guide: null })
    }
    try {
      const o = outcome(s, x, y)
      if (!o) return
      // Tries the edit, so a step that can't be done says so before the click.
      if (o.live) modeling.preview(o.edit ? o.edit(saved) : null)
      const from = 'from' in s && typeof s.from === 'object' ? s.from : s.tool === 'line' ? { ...s.points.at(-1)!, z: s.z } : null
      const guide: Drawing['guide'] = o.aim?.axis && from ? [from, o.aim.at, AXES[o.aim.axis]] : null
      report({ value: o.value, note: o.aim?.note ?? '', problem: false })
      show({ lines: o.lines ?? [], aim: o.aim, guide })
    } catch (error) {
      report({ value: '', note: message(error), problem: true })
    }
  }

  const closeLine = (s: Extract<Step, { tool: 'line' }>) => {
    const { points, z } = s
    reset()
    if (!isOutline(points)) return modeling.fail('Draw at least three points that enclose a face without crossing.')
    const face = { ...newBlock(points, z), name: 'Shape' }
    modeling.commit('Face drawn', (f) => ({ ...f, blocks: [...blocksOf(f), face] }))
    modeling.select([face.id])
  }

  /** Ends the running step. */
  const finish = (s: Step, x: number, y: number, entry: ReturnType<typeof parseEntry> = null): boolean => {
    try {
      const o = outcome(s, x, y, entry)
      if (!o) return false
      if (s.tool === 'line') {
        const at = o.aim!.at
        if (s.points.length > 2 && distance(at, s.points[0]!) < 1) closeLine(s)
        else if (distance(at, s.points.at(-1)!) >= 1) {
          step.current = { ...s, points: [...s.points, { x: at.x, y: at.y }] }
          lock.current = null
        }
        return true
      }
      if (!o.edit) return false
      const next = o.edit(saved)
      copied.current = null
      if (s.tool === 'move' && modeling.copy) copied.current = { ids: s.ids, by: minus(o.aim!.at, s.from) }
      reset()
      // The result is ready. Running the edit again would give new parts other ids than the ones selected below.
      modeling.commit(o.label!, () => next)
      if (s.tool === 'move' || s.tool === 'rotate') modeling.select(s.ids)
      else if (s.tool === 'rectangle' || s.tool === 'circle' || s.tool === 'offset') modeling.select([next.blocks!.at(-1)!.id])
      return true
    } catch (error) {
      modeling.fail(message(error))
      return false
    }
  }

  const begin = (x: number, y: number) => {
    const ray = rayAt(x, y)
    const hit = hitAt(ray)
    copied.current = null
    const { mark } = hit ?? {}
    if (tool === 'erase') {
      if (mark?.type === 'block' || mark?.type === 'item') modeling.erase(mark.id)
      return
    }
    if (tool === 'paint') {
      if (!hit || !mark) return
      // A wall span looks along its own -z, so the room is on the side the pointer sees.
      if (mark.type === 'wall') {
        const wall = saved.walls.find((w) => w.id === mark.id)!
        const front = { x: unit(wall.a, wall.b).y, y: -unit(wall.a, wall.b).x }
        const side = hit.normal.x * front.x + hit.normal.y * front.y
        return modeling.paint({ type: 'wall', id: mark.id, roomId: side > 0.5 ? mark.front : side < -0.5 ? mark.back : null })
      }
      return modeling.paint(mark)
    }
    if (tool === 'push') {
      if (!hit || !mark) return modeling.fail('Click a face of a shape, a wall or the top of a wall.')
      if (mark.type === 'block') {
        const block = blocksOf(saved).find((b) => b.id === mark.id)!
        const face: Face = block.height === 0 || hit.normal.z > 0.5 ? { kind: 'top' } : hit.normal.z < -0.5 ? { kind: 'bottom' } : sideAt(block, hit.at)
        const from = face.kind === 'top' ? { ...hit.at, z: block.bottom + block.height } : hit.at
        step.current = { tool, what: { block: block.id, face }, from, normal: faceNormal(block, face) }
      } else if (mark.type === 'wall') {
        const wall = saved.walls.find((w) => w.id === mark.id)!
        const out = { x: unit(wall.a, wall.b).y, y: -unit(wall.a, wall.b).x }
        if (hit.normal.z > 0.5) step.current = { tool, what: { ceiling: true }, from: { ...hit.at, z: saved.height }, normal: { x: 0, y: 0, z: 1 } }
        else step.current = { tool, what: { wall: wall.id }, from: hit.at, normal: { ...scale(out, hit.normal.x * out.x + hit.normal.y * out.y < 0 ? -1 : 1), z: 0 } }
      } else modeling.fail(mark.type === 'item' ? 'Furniture keeps the size from the catalog.' : 'Draw a rectangle here first, then pull it up.')
      return
    }
    if (tool === 'offset') {
      const block = mark?.type === 'block' && hit!.normal.z > 0.5 ? blocksOf(saved).find((b) => b.id === mark.id) : undefined
      if (block && block.height > 0) step.current = { tool, block }
      else modeling.fail('Click the top of a shape that has height.')
      return
    }
    if (tool === 'rotate') {
      const ids = partsAt(hit)
      if (!ids.length) return modeling.fail('Click a shape or a piece of furniture to turn it.')
      const blocks = blocksOf(saved).filter((b) => ids.includes(b.id))
      const center = blocks.length ? blockSize(blocks).center : saved.items.find((i) => i.id === ids[0])!
      const z = Math.max(0, hit!.at.z)
      step.current = { tool, ids, center: { x: center.x, y: center.y }, z, from: distance(center, hit!.at) > 50 ? angleOf(center, hit!.at) : 0 }
      return
    }
    const aim = aimAt(x, y, null)
    if (!aim) return
    if (tool === 'move') {
      const ids = partsAt(hit).length ? partsAt(hit) : [...modeling.ids]
      if (!ids.length) return modeling.fail('Click a shape or a piece of furniture to move it. Walls move with Push/Pull.')
      step.current = { tool, ids, from: aim.at }
    } else if (tool === 'measure') step.current = { tool, from: aim.at }
    else if (tool === 'rectangle' && hit && Math.abs(hit.normal.z) < 0.3) {
      const out = unit({ x: 0, y: 0 }, hit.normal)
      // The start stays on the wall face: rounding to the grid would lift it off.
      const from = aim.color ? aim.at : { ...hit.at, z: round(hit.at.z) }
      const lift = (hit.at.x - from.x) * out.x + (hit.at.y - from.y) * out.y
      step.current = { tool, from: { ...add(from, scale(out, lift)), z: from.z }, wall: { along: { x: -out.y, y: out.x }, out } }
    } else if (tool === 'line') step.current = { tool, points: [{ x: aim.at.x, y: aim.at.y }], z: aim.at.z }
    else if (tool === 'rectangle') step.current = { tool, from: aim.at, wall: null }
    else if (tool === 'circle') step.current = { tool, from: aim.at }
  }

  const take = (text: string): boolean => {
    const s = step.current
    const entry = parseEntry(text, s?.tool === 'rectangle')
    if (!entry) return false
    if (entry.kind === 'array') {
      const last = copied.current
      if (!last) return false
      copied.current = null
      modeling.commit('Row of copies made', (f) => arrayParts(f, last.ids, last.by, entry.count, entry.divide))
      return true
    }
    const at = pointer.current
    return s && at ? finish(s, at.x, at.y, entry) : false
  }

  const latest = useRef({ hover, begin, finish, reset, take, closeLine, modeling })
  useEffect(() => {
    latest.current = { hover, begin, finish, reset, take, closeLine, modeling }
  })
  useEffect(() => {
    const el = gl.domElement
    let from: { id: number; x: number; y: number } | null = null
    const move = (e: PointerEvent) => {
      // A held button turns the camera.
      if (e.buttons === 0) latest.current.hover(e.clientX, e.clientY)
    }
    const down = (e: PointerEvent) => {
      from = e.button === 0 && !from ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null
    }
    const up = (e: PointerEvent) => {
      const press = from
      from = null
      if (press?.id !== e.pointerId || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) return
      pointer.current = { x: e.clientX, y: e.clientY }
      if (step.current) latest.current.finish(step.current, e.clientX, e.clientY)
      else latest.current.begin(e.clientX, e.clientY)
      if (step.current) latest.current.hover(e.clientX, e.clientY)
    }
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog, [role=tablist]')) return
      const now = latest.current
      const axis = ({ ArrowRight: 'x', ArrowLeft: 'y', ArrowUp: 'z' } as Record<string, Axis | undefined>)[e.key]
      if (e.key === 'Escape') {
        if (step.current) now.reset()
        else now.modeling.leave()
      } else if (e.key === 'Enter' && step.current?.tool === 'line') now.closeLine(step.current)
      else if (axis && step.current) {
        e.preventDefault()
        lock.current = lock.current === axis ? null : axis
      } else if (e.key === 'Alt' && !e.repeat) {
        e.preventDefault()
        now.modeling.toggleCopy()
      } else return
      if (pointer.current && step.current) now.hover(pointer.current.x, pointer.current.y)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointerup', up)
    addEventListener('keydown', key)
    const unhook = onEntry((text) => latest.current.take(text))
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointerup', up)
      removeEventListener('keydown', key)
      unhook()
      latest.current.reset()
    }
  }, [gl, tool])
  // Undo can take away the part a step works on.
  const before = useRef(saved)
  useEffect(() => {
    if (before.current !== saved && step.current) latest.current.reset()
    before.current = saved
  }, [saved])

  const { lines, aim, guide } = drawing
  const points = (list: readonly Point3[]) => list.map((p) => world({ ...p, z: p.z + 4 }))
  return (
    <>
      {guide && <Line layers={OVERLAY} points={points([guide[0], guide[1]])} color={guide[2]} lineWidth={2.5} depthTest={false} renderOrder={8} raycast={() => null} />}
      {lines.map((l, i) => <Line key={i} layers={OVERLAY} points={points(l)} color="#d10f10" lineWidth={2} depthTest={false} renderOrder={9} raycast={() => null} />)}
      {aim && (
        <Html center position={world(aim.at)} zIndexRange={[6, 0]} className="pointer-events-none">
          <span className="block size-2.5 rounded-full ring-2 ring-white" style={{ background: aim.color ?? '#16191d' }} />
        </Html>
      )}
    </>
  )
}

/** Dimension lines of the open level, with their length on top. */
export function Measurements({ floor, base, selected, onPick }: { floor: Floor; base: number; selected: string | null; onPick?: (id: string) => void }) {
  return (floor.measurements ?? []).map(({ id, a, b }) => {
    const [p, q] = [a, b].map((v) => new THREE.Vector3(v.x / 1000, base + v.z / 1000, v.y / 1000)) as [THREE.Vector3, THREE.Vector3]
    return (
      <group key={id}>
        <Line layers={OVERLAY} points={[p, q]} color={selected === id ? '#d10f10' : '#16191d'} lineWidth={1.5} depthTest={false} renderOrder={7} raycast={() => null} />
        <Html center position={p.clone().add(q).multiplyScalar(0.5)} zIndexRange={[5, 0]} className={onPick ? undefined : 'pointer-events-none'}>
          <button type="button" disabled={!onPick} onClick={() => onPick?.(id)} className="cursor-pointer rounded-full bg-invert px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-on-invert tabular aria-pressed:bg-accent aria-pressed:text-white" aria-pressed={selected === id}>{meters(gap3(a, b))}</button>
        </Html>
      </group>
    )
  })
}
