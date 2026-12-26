import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Check, Maximize, Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/cn'
import { newId } from '@/lib/id'
import { meters, number, squareMeters } from '@/lib/format'
import { blocksOf, blockSize } from '@/domain/blocks'
import { calibrate, clampOpening, floorBounds, moveCorner, OPENING_DEFAULT, slideWall, wallLength, withWalls, type Opening, type OpeningType, type Wall } from '@/domain/design'
import { add, distance, dot, interiorPoint, normalOf, project, scale, signedArea, subtract, unit, type Point } from '@/domain/geometry'
import { FIXTURES, SYSTEM_LABEL } from '@/domain/mepCatalog'
import { layerOfItem, withLayers, type LayerId } from '@/domain/layers'
import { heightIn, mepOf, movePoint, RUN_HEIGHT, snapRun, type MepPoint } from '@/domain/mep'
import { snapWallPoint, toGrid } from '@/domain/snap'
import { useFileUrl } from '../../hooks/useFileUrl'
import { useSize } from '../../hooks/useSize'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Input } from '../../ui/Field'
import { Labeled } from '../../ui/Labeled'
import { svgPath } from '../../ui/svgPath'
import { SYSTEM_COLOR } from '../../ui/systemColor'
import { BlockSymbol, DimensionLines, ItemSymbol, LengthLabel, MepLayer, OpeningSymbol } from './planSymbols'
import { ASSET_DRAG, useStudio } from './useStudio'

interface Viewport {
  x: number
  y: number
  /** Millimetres per screen pixel. */
  zoom: number
}

type Drag =
  | { kind: 'pan'; start: Viewport; moved: boolean }
  | { kind: 'item' | 'block'; id: string; grab: Point; moved: boolean }
  | { kind: 'wall'; wall: Wall; from: Point; moved: boolean }
  | { kind: 'corner'; corner: Point; moved: boolean }
  | { kind: 'opening'; opening: Opening; moved: boolean }
  | { kind: 'fixture'; point: MepPoint; grab: Point; moved: boolean }

/** The two layers people switch most, one tap away on the plan. */
const QUICK: readonly [LayerId, string][] = [['dimensions', 'Dimensions'], ['items', 'Furniture']]

export function PlanCanvas() {
  const studio = useStudio()
  const { floor, analysis, tool, selection, detection, catalog, mepMode, hidden, pipe } = studio
  const shows = (layer: LayerId) => !hidden.includes(layer)
  const [box, size] = useSize<HTMLDivElement>()
  const svg = useRef<SVGSVGElement>(null)
  const [viewport, setViewport] = useState<Viewport | null>(null)
  const drag = useRef<Drag | null>(null)
  const pressedAt = useRef<Point>({ x: 0, y: 0 })
  /** The room under a press. It becomes the selection if the press ends without a pan. */
  const pressedRoom = useRef<string | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  /** Clicked points of the wall, calibration or measuring line in progress. */
  const [trace, setTrace] = useState<Point[]>([])
  const [measured, setMeasured] = useState<Point[] | null>(null)
  const [typed, setTyped] = useState('')
  const [scaleLine, setScaleLine] = useState<[Point, Point] | null>(null)
  const planUrl = useFileUrl(floor.plan?.imageId)

  const fit = useCallback(() => {
    if (!size.width) return
    const bounds = floorBounds(floor)
    // Room for three dimension lines, which keep their size on screen.
    const margin = 200
    const zoom = Math.max((bounds.width + 300) / Math.max(120, size.width - margin), (bounds.height + 300) / Math.max(120, size.height - margin))
    setViewport({ zoom, x: bounds.center.x - (size.width * zoom) / 2, y: bounds.center.y - (size.height * zoom) / 2 })
  }, [floor, size])
  const fitted = useRef({ key: '', width: 0 })
  /** True once the user zooms or pans. Until then the plan keeps filling the canvas. */
  const framed = useRef(false)
  useEffect(() => {
    // Refit when another floor, a new drawing, a new scale or a new width arrives, never while editing.
    const key = [floor.id, floor.plan?.imageId, floor.plan?.mmPerPx].join('|')
    const { key: before, width } = fitted.current
    if (!size.width || (before === key && width === size.width)) return
    fitted.current = { key, width: size.width }
    if (before !== key || !framed.current) {
      framed.current = false
      fit()
    } else setViewport((v) => v && { ...v, x: v.x + ((width - size.width) / 2) * v.zoom })
  }, [fit, floor, size.width])

  // Another tool, floor or pipe system starts with a clean line. So does undo, which can remove the wall the line hangs on.
  const owner = [tool, floor.id, pipe.system, pipe.circuit, studio.rewinds].join('|')
  const [traceOwner, setTraceOwner] = useState(owner)
  if (traceOwner !== owner) {
    setTraceOwner(owner)
    setTrace([])
    setMeasured(null)
    setTyped('')
  }

  const zoomAt = useCallback((factor: number, at?: Point) => {
    framed.current = true
    setViewport((v) => {
      if (!v) return v
      const zoom = Math.min(80, Math.max(0.8, v.zoom * factor))
      const c = at ?? { x: size.width / 2, y: size.height / 2 }
      return { zoom, x: v.x + c.x * (v.zoom - zoom), y: v.y + c.y * (v.zoom - zoom) }
    })
  }, [size])
  useEffect(() => {
    const el = svg.current
    if (!el) return
    // React listens to wheel passively, which cannot stop the page from zooming.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      if (e.ctrlKey || !e.shiftKey) zoomAt(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), { x: e.clientX - rect.left, y: e.clientY - rect.top })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const zoom = viewport?.zoom ?? 20
  const toPlan = (e: { clientX: number; clientY: number }): Point => {
    const rect = svg.current!.getBoundingClientRect()
    return { x: (viewport?.x ?? 0) + (e.clientX - rect.left) * zoom, y: (viewport?.y ?? 0) + (e.clientY - rect.top) * zoom }
  }
  const reach = 14 * zoom
  const last = trace.at(-1) ?? null

  /** Where the running line ends: typed length first, then snapping. */
  function endPoint(p: Point): Point {
    if (tool === 'calibrate') {
      if (!last) return p
      const d = subtract(p, last)
      return Math.abs(d.x) < Math.abs(d.y) * 0.08 ? { x: last.x, y: p.y } : Math.abs(d.y) < Math.abs(d.x) * 0.08 ? { x: p.x, y: last.y } : p
    }
    if (tool === 'pipe') return snapRun(mepOf(floor), pipe.system, pipe.circuit, p, reach, last).point
    const { point } = snapWallPoint(floor, p, reach, last)
    const length = Number(typed.replace(',', '.'))
    if (last && length > 0 && distance(last, point) > 1) return add(last, scale(unit(last, point), length))
    return point
  }

  function finishRun(points: Point[]) {
    setTrace([])
    if (points.length < 2) return
    const run = { id: newId('run'), system: pipe.system, points, height: heightIn(floor, RUN_HEIGHT[pipe.system]), size: null, circuit: pipe.circuit }
    studio.editMep(`${SYSTEM_LABEL[pipe.system]} line added`, (mep) => ({ ...mep, runs: [...mep.runs, run] }))
  }

  function addPoint(p: Point) {
    const point = endPoint(p)
    setTyped('')
    if (tool === 'calibrate') {
      if (!last) return setTrace([point])
      if (distance(last, point) < reach / 2) return
      setScaleLine([last, point])
      setTrace([])
      return
    }
    if (tool === 'measure') {
      setMeasured(null)
      if (trace.length > 2 && distance(trace[0]!, point) < reach) {
        setMeasured(trace)
        setTrace([])
      } else setTrace([...trace, point])
      return
    }
    if (!last) return setTrace([point])
    if (tool === 'pipe') {
      if (distance(last, point) < 20) return
      // A line that lands on a connection or another line is finished.
      if (snapRun(mepOf(floor), pipe.system, pipe.circuit, p, reach, last).joined) finishRun([...trace, point])
      else setTrace([...trace, point])
      return
    }
    if (distance(last, point) < 50) return
    const joined = snapWallPoint(floor, point, 1, null).joined
    studio.commit('Wall added', (f) => withWalls(f, [...f.walls, { id: newId('wall'), a: last, b: point, thickness: 150, kind: 'existing' }]))
    // A wall that closes onto another one ends the run.
    setTrace(joined ? [] : [point])
  }

  /** The finger or mouse that owns the running drag. */
  const pointer = useRef(-1)
  const savedFloor = () => studio.design.floors.find((f) => f.id === floor.id)!

  /** The door or window that would land at `p`. */
  function openingAt(p: Point, type: OpeningType): Opening | null {
    const near = floor.walls.map((wall) => ({ wall, hit: project(p, wall.a, wall.b) })).sort((a, b) => a.hit.distance - b.hit.distance)[0]
    if (!near || near.hit.distance > near.wall.thickness / 2 + reach * 1.5) return null
    return clampOpening({ id: 'new', wallId: near.wall.id, type, at: toGrid(near.hit.t * wallLength(near.wall)), ...OPENING_DEFAULT[type], kind: 'existing' }, near.wall)
  }
  const ghost = cursor && (tool === 'door' || tool === 'window') ? openingAt(cursor, tool) : null

  useEffect(() => {
    if (tool === 'select') return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog')) return
      if (e.key === 'Escape') {
        if (trace.length || measured) {
          setTrace([])
          setMeasured(null)
          setTyped('')
        } else studio.setTool('select')
      } else if (tool === 'wall' && last && /^[0-9]$/.test(e.key)) setTyped((t) => (t + e.key).slice(0, 5))
      else if (tool === 'pipe' && e.key === 'Enter') finishRun(trace)
      else if (tool === 'wall' && e.key === 'Backspace') setTyped((t) => t.slice(0, -1))
      else if (tool === 'wall' && e.key === 'Enter' && typed && cursor) addPoint(cursor)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const begin = (e: ReactPointerEvent, next: Drag) => {
    if (tool !== 'select' || e.button !== 0) return
    e.stopPropagation()
    // A second finger must not take over a running drag.
    if (drag.current) return
    pointer.current = e.pointerId
    svg.current!.setPointerCapture(e.pointerId)
    pressedAt.current = { x: e.clientX, y: e.clientY }
    drag.current = next
  }

  function onMove(e: ReactPointerEvent) {
    if (drag.current && e.pointerId !== pointer.current) return
    const p = toPlan(e)
    setCursor(p)
    const d = drag.current
    if (!d) return
    const [dx, dy] = [e.clientX - pressedAt.current.x, e.clientY - pressedAt.current.y]
    // A click with an unsteady hand must not move anything.
    if (!d.moved && Math.hypot(dx, dy) <= 3) return
    d.moved = true
    if (d.kind === 'pan') {
      framed.current = true
      return setViewport({ ...d.start, x: d.start.x - dx * zoom, y: d.start.y - dy * zoom })
    }
    if (d.kind === 'item' || d.kind === 'block') studio.preview(studio.dragItem(d.id, subtract(p, d.grab)))
    if (d.kind === 'fixture') {
      const to = subtract(p, d.grab)
      studio.preview({ ...floor, mep: movePoint(mepOf(savedFloor()), d.point.id, { x: Math.round(to.x / 10) * 10, y: Math.round(to.y / 10) * 10 }) })
    }
    if (d.kind === 'corner') studio.preview(moveCorner(savedFloor(), d.corner, snapWallPoint(savedFloor(), p, reach, null, d.corner).point))
    if (d.kind === 'opening') {
      const wall = floor.walls.find((w) => w.id === d.opening.wallId)!
      const at = toGrid(project(p, wall.a, wall.b).t * wallLength(wall))
      studio.preview({ ...floor, openings: floor.openings.map((o) => (o.id === d.opening.id ? clampOpening({ ...d.opening, at }, wall) : o)) })
    }
    if (d.kind === 'wall') {
      // A wall slides sideways and takes its corners along.
      const n = normalOf(unit(d.wall.a, d.wall.b))
      const shift = scale(n, toGrid(dot(subtract(p, d.from), n)))
      if (distance(shift, { x: 0, y: 0 }) < 1) return studio.preview(null)
      studio.preview(slideWall(savedFloor(), d.wall, shift))
    }
  }

  function onUp(e: ReactPointerEvent) {
    if (e.pointerId !== pointer.current) return
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.kind === 'pan') {
      if (!d.moved) studio.select(pressedRoom.current ? { type: 'room', id: pressedRoom.current } : null)
      pressedRoom.current = null
      return
    }
    if (d.moved && floor !== savedFloor()) {
      const label = { item: 'Object moved', block: 'Shape moved', wall: 'Wall moved', corner: 'Corner moved', opening: 'Opening moved', fixture: 'MEP point moved' }[d.kind]
      studio.commit(label, () => floor)
    }
    // Selecting opens the inspector and narrows the canvas, so it waits for the end of the drag.
    if (d.kind === 'block') studio.pickBlock(d.id, e.shiftKey)
    if (d.kind === 'item') studio.select({ type: 'item', id: d.id })
    if (d.kind === 'wall') studio.select({ type: 'wall', id: d.wall.id })
    if (d.kind === 'opening') studio.select({ type: 'opening', id: d.opening.id })
    if (d.kind === 'fixture') studio.select({ type: 'fixture', id: d.point.id })
  }

  function onDown(e: ReactPointerEvent) {
    if (drag.current) return
    if (e.button === 1 || tool === 'select') {
      pointer.current = e.pointerId
      svg.current!.setPointerCapture(e.pointerId)
      pressedAt.current = { x: e.clientX, y: e.clientY }
      if (viewport) drag.current = { kind: 'pan', start: viewport, moved: false }
      return
    }
    if (e.button !== 0) return
    const p = toPlan(e)
    if (tool === 'fixture') {
      const kind = pipe.kind
      const point = { id: newId('point'), kind, x: Math.round(p.x / 10) * 10, y: Math.round(p.y / 10) * 10, height: heightIn(floor, FIXTURES[kind].height) }
      studio.editMep(`${FIXTURES[kind].label} added`, (mep) => ({ ...mep, points: [...mep.points, point] }))
      return
    }
    if (tool === 'door' || tool === 'window') {
      const opening = openingAt(p, tool)
      if (!opening) return
      const id = newId('opening')
      studio.commit(tool === 'door' ? 'Door added' : 'Window added', (f) => ({ ...f, openings: [...f.openings, { ...opening, id }] }))
      return
    }
    addPoint(p)
  }

  const is = (type: string, id: string) => selection?.type === type && selection.id === id
  const selectedWall = selection?.type === 'wall' ? floor.walls.find((w) => w.id === selection.id) : undefined
  const end = cursor && last ? endPoint(cursor) : null
  const shape = measured ?? (tool === 'measure' && end ? [...trace, end] : [])
  const measuredArea = measured ? Math.abs(signedArea(measured)) / 1e6 : 0
  const grid = zoom > 25 ? 5000 : zoom > 6 ? 1000 : 500

  return (
    <div
      ref={box}
      className="absolute inset-0 overflow-hidden"
      onDragOver={(e) => e.dataTransfer.types.includes(ASSET_DRAG) && e.preventDefault()}
      onDrop={(e) => {
        const asset = catalog.assets.find((a) => a.id === e.dataTransfer.getData(ASSET_DRAG))
        if (asset) studio.addAsset(asset, toPlan(e))
      }}
    >
      <svg
        ref={svg}
        role="application"
        aria-label={`Plan ${floor.name}`}
        className={cn('size-full touch-none select-none', tool === 'select' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair')}
        viewBox={`${viewport?.x ?? 0} ${viewport?.y ?? 0} ${Math.max(1, size.width) * zoom} ${Math.max(1, size.height) * zoom}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          drag.current = null
          studio.preview(null)
          studio.preview(null)
        }}
        onPointerLeave={() => setCursor(null)}
      >
        <defs>
          <pattern id="grid" width={grid} height={grid} patternUnits="userSpaceOnUse">
            <path d={`M${grid} 0H0V${grid}`} className="fill-none stroke-line [vector-effect:non-scaling-stroke]" strokeWidth={1} />
          </pattern>
        </defs>
        {viewport && shows('grid') && <rect x={viewport.x} y={viewport.y} width={size.width * zoom} height={size.height * zoom} fill="url(#grid)" />}
        {floor.plan?.visible && shows('trace') && planUrl && (
          <image href={planUrl} x={floor.plan.x} y={floor.plan.y} width={floor.plan.width * floor.plan.mmPerPx} height={floor.plan.height * floor.plan.mmPerPx} opacity={floor.plan.opacity} preserveAspectRatio="none" />
        )}

        {analysis.rooms.map((room) => {
          const material = catalog.materials.find((m) => m.id === room.settings.floorId)
          return (
            <path
              key={room.settings.id}
              d={[room.inner, ...room.holes].map(svgPath).join('')}
              fillRule="evenodd"
              fill={(shows('finishes') && material?.color) || 'transparent'}
              fillOpacity={is('room', room.settings.id) ? 0.55 : 0.28}
              className={cn('[vector-effect:non-scaling-stroke]', is('room', room.settings.id) && 'stroke-accent')}
              strokeWidth={2}
              onPointerDown={() => {
                pressedRoom.current = room.settings.id
              }}
            />
          )
        })}
        {shows('blocks') && blocksOf(floor).toSorted((a, b) => a.bottom + a.height - b.bottom - b.height).map((block) => (
          <g key={block.id} className={mepMode ? 'pointer-events-none opacity-40' : tool === 'select' ? 'cursor-move' : 'pointer-events-none'} onPointerDown={(e) => {
            begin(e, { kind: 'block', id: block.id, grab: subtract(toPlan(e), blockSize([block]).center), moved: false })
          }}>
            <title>{block.name}</title>
            <BlockSymbol block={block} color={catalog.materials.find((m) => m.id === block.materialId)?.color} selected={studio.blockIds.includes(block.id)} />
          </g>
        ))}
        {floor.items.filter((i) => shows(layerOfItem(i))).toSorted((a, b) => a.elevation + a.h - b.elevation - b.h).map((item) => (
          <g key={item.id} className={mepMode ? 'pointer-events-none opacity-40' : tool === 'select' ? 'cursor-move' : 'pointer-events-none'} onPointerDown={(e) => {
            begin(e, { kind: 'item', id: item.id, grab: subtract(toPlan(e), item), moved: false })
          }}>
            <title>{item.name}</title>
            <ItemSymbol item={item} selected={is('item', item.id)} shape={catalog.assets.find((a) => a.id === item.assetId)?.shape ?? 'custom'} />
          </g>
        ))}
        {shows('walls') && floor.walls.map((wall) => (
          <line
            key={wall.id}
            x1={wall.a.x} y1={wall.a.y} x2={wall.b.x} y2={wall.b.y}
            strokeWidth={wall.thickness}
            strokeLinecap="square"
            className={cn(is('wall', wall.id) ? 'stroke-accent' : wall.kind === 'new' ? 'stroke-info' : mepMode ? 'stroke-subtle' : 'stroke-fg', tool === 'select' && !mepMode ? 'cursor-move' : 'pointer-events-none')}
            onPointerDown={(e) => {
              begin(e, { kind: 'wall', wall, from: toPlan(e), moved: false })
            }}
          />
        ))}
        {shows('openings') && floor.openings.map((opening) => {
          const wall = floor.walls.find((w) => w.id === opening.wallId)
          return wall && (
            <g key={opening.id} className={tool === 'select' && !mepMode ? 'cursor-move' : 'pointer-events-none'} onPointerDown={(e) => {
              begin(e, { kind: 'opening', opening, moved: false })
            }}>
              <OpeningSymbol opening={opening} wall={wall} selected={is('opening', opening.id)} />
            </g>
          )
        })}
        {ghost && <g className="pointer-events-none opacity-60"><OpeningSymbol selected opening={ghost} wall={floor.walls.find((w) => w.id === ghost.wallId)!} /></g>}

        {shows('labels') && analysis.rooms.map((room) => {
          const at = interiorPoint(room.outline, room.holes)
          return room.areaM2 > (zoom * zoom) / 120 && (
            <g key={room.settings.id} transform={`translate(${at.x} ${at.y}) scale(${zoom})`} className="pointer-events-none">
              <text textAnchor="middle" className="fill-fg stroke-canvas stroke-[3px] text-xs font-semibold [paint-order:stroke]">{room.settings.name}</text>
              <text textAnchor="middle" y={15} className="fill-muted stroke-canvas stroke-[3px] text-[11px] tabular [paint-order:stroke]">{squareMeters(room.areaM2)}</text>
            </g>
          )
        })}
        <MepLayer
          floor={floor}
          zoom={zoom}
          hidden={hidden}
          selected={selection?.id}
          onPressPoint={mepMode && tool === 'select' ? (e, id) => {
            const point = mepOf(floor).points.find((q) => q.id === id)!
            begin(e, { kind: 'fixture', point, grab: subtract(toPlan(e), point), moved: false })
          } : undefined}
          onPressRun={mepMode && tool === 'select' ? (e, run) => {
            e.stopPropagation()
            studio.select({ type: 'run', id: run.id })
          } : undefined}
        />
        {shows('dimensions') && <DimensionLines floor={floor} zoom={zoom} />}
        {floor.walls.map((wall) => (is('wall', wall.id) || (wallLength(wall) / zoom > 70 && tool !== 'select' && !shows('dimensions'))) && <LengthLabel key={wall.id} a={wall.a} b={wall.b} zoom={zoom} offset={wall.thickness / 2 + 12 * zoom} strong={is('wall', wall.id)} />)}

        {detection?.walls.map((w, i) => (
          <line key={i} x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} strokeWidth={w.thickness} className="cursor-pointer stroke-success opacity-60 hover:stroke-danger" onPointerDown={(e) => {
            e.stopPropagation()
            // Openings point at walls by index, so removing one shifts the rest.
            studio.setDetection({
              walls: detection.walls.filter((_, k) => k !== i),
              openings: detection.openings.filter((o) => o.wall !== i).map((o) => (o.wall > i ? { ...o, wall: o.wall - 1 } : o)),
            })
          }}><title>Click to drop this proposed wall</title></line>
        ))}
        {detection?.openings.map((o, i) => {
          const w = detection.walls[o.wall]!
          const at = add(w.a, scale(unit(w.a, w.b), o.at))
          return <circle key={i} cx={at.x} cy={at.y} r={9 * zoom} className="pointer-events-none fill-card stroke-success [vector-effect:non-scaling-stroke]" strokeWidth={2} />
        })}

        {selectedWall && tool === 'select' && [selectedWall.a, selectedWall.b].map((corner, i) => (
          <circle key={i} cx={corner.x} cy={corner.y} r={7 * zoom} className="cursor-grab fill-card stroke-accent [vector-effect:non-scaling-stroke]" strokeWidth={2.5} onPointerDown={(e) => begin(e, { kind: 'corner', corner, moved: false })} />
        ))}

        {tool === 'wall' && last && end && (
          <g className="pointer-events-none">
            <line x1={last.x} y1={last.y} x2={end.x} y2={end.y} strokeWidth={150} strokeLinecap="square" className="stroke-accent opacity-50" />
            <LengthLabel a={last} b={end} zoom={zoom} offset={75 + 18 * zoom} strong />
          </g>
        )}
        {tool === 'pipe' && last && end && (
          <g className="pointer-events-none" stroke={SYSTEM_COLOR[pipe.system]}>
            <path d={`M${[...trace, end].map((q) => `${q.x} ${q.y}`).join('L')}`} strokeWidth={3} className="fill-none [vector-effect:non-scaling-stroke]" />
            <LengthLabel a={last} b={end} zoom={zoom} offset={16 * zoom} strong />
          </g>
        )}
        {tool === 'calibrate' && last && end && <line x1={last.x} y1={last.y} x2={end.x} y2={end.y} className="pointer-events-none stroke-accent [vector-effect:non-scaling-stroke]" strokeWidth={2.5} />}
        {scaleLine && <line x1={scaleLine[0].x} y1={scaleLine[0].y} x2={scaleLine[1].x} y2={scaleLine[1].y} className="stroke-accent [vector-effect:non-scaling-stroke]" strokeWidth={3} />}
        {shape.length > 1 && (
          <g className="pointer-events-none">
            <path d={measured ? svgPath(shape) : `M${shape.map((p) => `${p.x} ${p.y}`).join('L')}`} className={cn('stroke-accent [vector-effect:non-scaling-stroke]', measured ? 'fill-accent/10' : 'fill-none')} strokeWidth={2} />
            {shape.map((p, i) => {
              const next = shape[i + 1] ?? (measured ? shape[0] : undefined)
              return next && <LengthLabel key={i} a={p} b={next} zoom={zoom} strong />
            })}
          </g>
        )}
        {tool !== 'select' && trace.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={5 * zoom} className="pointer-events-none fill-accent" />)}
        {cursor && !last && (tool === 'pipe' || tool === 'wall' || tool === 'measure' || tool === 'calibrate') && (() => {
          const p = endPoint(cursor)
          return <circle cx={p.x} cy={p.y} r={5 * zoom} className="pointer-events-none fill-none stroke-accent [vector-effect:non-scaling-stroke]" strokeWidth={2} />
        })()}
      </svg>

      <p role="status" className="pointer-events-none absolute top-3 left-1/2 max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-full bg-invert px-4 py-2 text-center text-xs font-medium text-on-invert shadow-float empty:hidden">
        {tool === 'calibrate' && (last ? 'Click the other end of the dimension line' : 'Click one end of a dimension line on the plan')}
        {tool === 'wall' && (last ? (typed ? `${typed} mm, press Enter` : 'Click the end of the wall or type its length in mm. Esc to stop.') : 'Click where the wall starts')}
        {(tool === 'door' || tool === 'window') && (floor.walls.length ? `Click a wall to place a ${tool === 'door' ? 'door' : 'window'}` : 'Draw a wall first')}
        {tool === 'fixture' && `Click where the ${FIXTURES[pipe.kind].label.toLowerCase()} goes. Esc to stop.`}
        {tool === 'pipe' && (last ? 'Click the next bend. Click a connection point to finish.' : `Click where the ${SYSTEM_LABEL[pipe.system].toLowerCase()} line starts`)}
        {tool === 'measure' && (measured ? `Area ${squareMeters(measuredArea)}, volume ${number((measuredArea * floor.height) / 1000)} m³` : trace.length > 2 ? 'Click the first point to get area and volume' : 'Click point by point to measure')}
      </p>

      {tool === 'pipe' && trace.length > 1 && <Button variant="accent" size="sm" className="absolute top-14 left-1/2 -translate-x-1/2" onClick={() => finishRun(trace)}><Check aria-hidden className="size-4" />Finish line</Button>}

      <div className="absolute bottom-3 left-3 flex max-w-[calc(100%-5rem)] flex-wrap items-center gap-1.5">
        {QUICK.map(([layer, label]) => <Button key={layer} variant={shows(layer) ? 'ink' : 'card'} size="sm" aria-pressed={shows(layer)} onClick={() => studio.setHidden(withLayers(hidden, [layer], !shows(layer)))}>{label}</Button>)}
        {cursor && <p className="rounded-full bg-card px-3 py-1.5 text-xs text-muted shadow-card tabular max-lg:hidden">X {number(Math.round(cursor.x))} Y {number(Math.round(cursor.y))} mm</p>}
      </div>

      <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
        <Button variant="card" size="icon" aria-label="Zoom in" onClick={() => zoomAt(0.8)}><Plus aria-hidden className="size-4" /></Button>
        <Button variant="card" size="icon" aria-label="Zoom out" onClick={() => zoomAt(1.25)}><Minus aria-hidden className="size-4" /></Button>
        <Button variant="card" size="icon" aria-label="Fit to screen" onClick={() => {
          framed.current = false
          fit()
        }}><Maximize aria-hidden className="size-4" /></Button>
      </div>

      {scaleLine && <CalibrateDialog line={scaleLine} onClose={() => setScaleLine(null)} />}
    </div>
  )
}

function CalibrateDialog({ line: [a, b], onClose }: { line: [Point, Point]; onClose: () => void }) {
  const studio = useStudio()
  const { floor } = studio
  const [text, setText] = useState('')
  const real = Number(text.replace(/[.\s]/g, '').replace(',', '.'))
  return (
    <Dialog title="What is the real length?" description="Type the number written on the plan for this line. Walls you already drew adjust with it." onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault()
        if (!(real >= 100)) return
        studio.commit('Scale calibrated', (f) => calibrate(f, (f.plan!.mmPerPx * real) / distance(a, b)))
        studio.setTool('select')
        studio.setPanel('plan')
        onClose()
      }}>
        <Labeled label="Real length in mm" hint={`Now measures ${meters(distance(a, b))} at the ${floor.plan?.calibrated ? 'last' : 'estimated'} scale.`}>
          <Input inputMode="numeric" placeholder="10000" value={text} onChange={(e) => setText(e.target.value)} />
        </Labeled>
        <Button type="submit" variant="accent" className="w-full" disabled={!(real >= 100)}>Apply scale</Button>
      </form>
    </Dialog>
  )
}
