import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Catalog, Material } from '@/domain/catalog'
import type { Floor, Opening, Wall } from '@/domain/design'
import { unit, type Point } from '@/domain/geometry'
import type { LayerId } from '@/domain/layers'
import { analyzeFloor, cornerReach, openingsIn, wallPieces, type Room, type WallSpan } from '@/domain/rooms'
import { boxGeometry, paint, surface } from './surfaces'

const M = 0.001
const BARE = { floor: '#cfc9c0', wall: '#eeeae3', ceiling: '#f6f4f0', cap: '#4a4d52', outside: '#d9d4cc' }

const GLASS = paint('#8b95a5', { opacity: 0.16 })

function shapeOf(outline: readonly Point[], holes: readonly (readonly Point[])[]): THREE.ShapeGeometry {
  const vector = (p: Point) => new THREE.Vector2(p.x * M, -p.y * M)
  const shape = new THREE.Shape(outline.map(vector))
  shape.holes.push(...holes.map((h) => new THREE.Path(h.map(vector))))
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2)
}

function RoomSurfaces({ room, height, ceiling, material, onPick }: { room: Room; height: number; ceiling: boolean; material: (id: string | null) => Material | undefined; onPick?: (id: string) => void }) {
  // The slab follows the wall centre lines, so doorways have a floor too.
  const geometry = useMemo(() => shapeOf(room.outline, room.holes), [room])
  useEffect(() => () => geometry.dispose(), [geometry])
  const floor = material(room.settings.floorId)
  const top = material(room.settings.ceilingId)
  const topSurface = useMemo(() => {
    const made = (top ? surface(top) : paint(BARE.ceiling)).clone()
    made.side = THREE.BackSide
    return made
  }, [top])
  return (
    <>
      <mesh userData={{ mark: { type: 'floor', id: room.settings.id } }} geometry={geometry} material={floor ? surface(floor) : paint(BARE.floor)} receiveShadow onClick={(e) => {
        if (e.delta > 4 || !onPick) return
        e.stopPropagation()
        onPick(room.settings.id)
      }} />
      {ceiling && <mesh userData={{ mark: { type: 'ceiling', id: room.settings.id } }} geometry={geometry} material={topSurface} position-y={height * M} />}
    </>
  )
}

/** Position and turn of a group that sits at wall end `a`, x along the wall and y up. */
function wallFrame(wall: Wall): { position: [number, number, number]; rotation: [number, number, number] } {
  const d = unit(wall.a, wall.b)
  return { position: [wall.a.x * M, 0, wall.a.y * M], rotation: [0, -Math.atan2(d.y, d.x), 0] }
}

function Box({ size: [w, h, d], at, material, shadow = true }: { size: readonly [number, number, number]; at: readonly [number, number, number]; material: THREE.Material | THREE.Material[]; shadow?: boolean }) {
  const geometry = useMemo(() => boxGeometry(w, h, d), [w, h, d])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} material={material} position={[...at]} castShadow={shadow} receiveShadow={shadow} />
}

function OpeningModel({ opening: o, wall, onPick }: { opening: Opening; wall: Wall; onPick?: (id: string) => void }) {
  const [w, h, t] = [o.width * M, o.height * M, wall.thickness * M + 0.02]
  const frame = paint(o.type === 'door' ? '#8a6242' : '#33373c')
  const bar = 0.045
  const leafWidth = w - 2 * bar
  return (
    <group userData={{ mark: { type: 'opening', id: o.id } }} position={[o.at * M, o.sill * M, 0]} onClick={(e) => {
      if (e.delta > 4 || !onPick) return
      e.stopPropagation()
      onPick(o.id)
    }}>
      {[-1, 1].map((s) => <Box key={s} size={[bar, h, t]} at={[s * (w / 2 - bar / 2), h / 2, 0]} material={frame} />)}
      <Box size={[w, bar, t]} at={[0, h - bar / 2, 0]} material={frame} />
      {o.type === 'window' && (
        <>
          <Box size={[w, bar, t]} at={[0, bar / 2, 0]} material={frame} />
          {w > 1 && <Box size={[bar * 0.8, h, 0.05]} at={[0, h / 2, 0]} material={frame} />}
          <mesh position={[0, h / 2, 0]} material={paint('#bcd8e6', { roughness: 0.05, opacity: 0.28 })}><planeGeometry args={[w - bar, h - bar]} /></mesh>
          <mesh position={[0, h / 2, 0]} rotation-y={Math.PI} material={paint('#bcd8e6', { roughness: 0.05, opacity: 0.28 })}><planeGeometry args={[w - bar, h - bar]} /></mesh>
        </>
      )}
      {o.type === 'door' && o.width < 1300 && (
        <group position={[-w / 2 + bar, 0, -t / 2 + 0.02]} rotation-y={1.35}>
          <Box size={[leafWidth, h - bar, 0.04]} at={[leafWidth / 2, (h - bar) / 2, 0]} material={paint('#a97f58', { roughness: 0.55 })} />
          <Box size={[0.1, 0.02, 0.09]} at={[leafWidth - 0.09, 1, 0]} material={paint('#c9ccd0', { roughness: 0.25, metalness: 0.9 })} />
        </group>
      )}
    </group>
  )
}

function SpanModel({ span, floor, cutAt, ghost, hidden, roomWall, onPickOpening }: { span: WallSpan; floor: Floor; cutAt?: number; ghost: boolean; hidden: readonly LayerId[]; roomWall: (roomId: string | null) => THREE.Material; onPickOpening?: (id: string) => void }) {
  const pieces = useMemo(() => wallPieces(span, floor.openings, Math.min(floor.height, cutAt ?? Infinity), cornerReach(span.wall, floor.walls)), [span, floor.openings, floor.height, floor.walls, cutAt])
  const cap = paint(BARE.cap)
  const end = paint(BARE.outside, { roughness: 0.85 })
  // Box faces in three.js order: +x, -x, +y, -y, +z, -z. The front of a span looks along -z.
  const materials = ghost ? GLASS : [end, end, cap, end, roomWall(span.back), roomWall(span.front)]
  return (
    <>
      {!hidden.includes('walls') && pieces.map((p) => {
        const [w, h] = [(p.to - p.from) * M, (p.top - p.bottom) * M]
        return <Box key={`${p.from}-${p.bottom}`} size={[w, h, span.wall.thickness * M]} at={[((p.from + p.to) / 2) * M, p.bottom * M + h / 2, 0]} material={materials} shadow={!ghost} />
      })}
      {cutAt === undefined && !hidden.includes('openings') && openingsIn(span, floor.openings).map((o) => <OpeningModel key={o.id} opening={o} wall={span.wall} onPick={onPickOpening} />)}
    </>
  )
}

/** Walls, floors, doors and windows of one level. Furniture comes from the caller. */
export function FloorModel({ floor, catalog, ceiling = false, ghost = false, hidden, cutAt, onPickRoom, onPickWall, onPickOpening }: { floor: Floor; catalog: Catalog; ceiling?: boolean; ghost?: boolean; hidden: readonly LayerId[]; cutAt?: number; onPickRoom?: (id: string) => void; onPickWall?: (id: string) => void; onPickOpening?: (id: string) => void }) {
  const analysis = useMemo(() => analyzeFloor(floor), [floor])
  const material = (id: string | null) => (hidden.includes('finishes') ? undefined : catalog.materials.find((m) => m.id === id))
  const settings = new Map(analysis.rooms.map((r) => [r.settings.id, r.settings]))
  const roomWall = (roomId: string | null) => {
    if (!roomId) return paint(BARE.outside, { roughness: 0.85 })
    const chosen = material(settings.get(roomId)?.wallId ?? null)
    return chosen ? surface(chosen) : paint(BARE.wall, { roughness: 0.85 })
  }
  return (
    <group>
      {analysis.rooms.map((room) => <RoomSurfaces key={room.settings.id} room={room} height={floor.height} ceiling={ceiling && !ghost && !hidden.includes('ceiling')} material={material} onPick={onPickRoom} />)}
      {analysis.spans.map((span) => (
        <group key={`${span.wall.id}-${span.from}`} userData={{ mark: { type: 'wall', id: span.wall.id, front: span.front, back: span.back } }} {...wallFrame(span.wall)} onClick={(e) => {
          // Glass walls let a click through to what stands behind them.
          if (e.delta > 4 || !onPickWall || ghost) return
          e.stopPropagation()
          onPickWall(span.wall.id)
        }}>
          <SpanModel span={span} floor={floor} cutAt={cutAt} ghost={ghost} hidden={hidden} roomWall={roomWall} onPickOpening={onPickOpening} />
        </group>
      ))}
    </group>
  )
}
