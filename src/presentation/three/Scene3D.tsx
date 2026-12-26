import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Html, OrbitControls, OrthographicCamera } from '@react-three/drei'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { meters } from '@/lib/format'
import type { Catalog } from '@/domain/catalog'
import { floorBounds, type Floor, type PlacedItem } from '@/domain/design'
import type { Detail, Target } from '@/domain/detail'
import { subtract, type Point } from '@/domain/geometry'
import { levelsOf } from '@/domain/bim'
import { blocksOf, blockSize } from '@/domain/blocks'
import { layerOfItem, type LayerId } from '@/domain/layers'
import { SYSTEMS } from '@/domain/mepCatalog'
import { canStand } from '@/domain/rooms'
import { BlockModel } from './BlockModel'
import { FloorModel } from './FloorModel'
import { Inspecting } from './Inspecting'
import { ItemModel } from './ItemModel'
import { LineStyle, OVERLAY, type FaceStyle } from './LineStyle'
import { MepModel } from './MepModel'
import { Measurements, Modeler, type Modeling } from './Modeler'
import { QUALITY, useQuality, watchFrame } from './quality'
import { pathTrace, type TraceOptions } from './pathTrace'
import { CAPS, type Cut } from './cut'
import { SectionCut } from './SectionCut'
import { enterVr } from './vr'
import { writeModel, type ModelFile } from './writeModel'
import { walkStart } from './walkStart'

export type Daylight = 'day' | 'evening' | 'night'
export type CameraMode = 'orbit' | 'walk'

/** Directions to look from. `front` is the bottom of the plan. */
const VIEWS = { corner: [-0.3, 1.5, 0.85], iso: [1, 1, 1], top: [0, 1, 0.001], front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0] } as const
export type ViewName = keyof typeof VIEWS

export interface SceneApi {
  /** The floor point under a screen position, in plan millimetres. */
  pick(clientX: number, clientY: number): Point | null
  /** What the canvas shows, or the same view at a size of its own. */
  picture(size?: { width: number; height: number }): Promise<Blob>
  trace(options: TraceOptions): Promise<Blob>
  /** The building without selection marks. STL is in millimetres with z up, the others in metres. */
  exportModel(file: ModelFile): Promise<Blob>
  /** Puts the walk into a headset. Only in walk mode. */
  enterVr(): Promise<unknown>
  look(from: ViewName): void
}

interface SceneProps {
  /** From the ground up. Floors above the active one stay hidden. */
  floors: readonly Floor[]
  floor: Floor
  catalog: Catalog
  mode: CameraMode
  daylight: Daylight
  /** Pipes and cables stay hidden unless the caller says otherwise. Clients never see them. */
  hidden?: readonly LayerId[]
  /** `low` cuts walls at chest height when seen from outside. `glass` lets pipes read through them. */
  wallLook?: 'solid' | 'low' | 'glass'
  selectedMep?: string | null
  onPickMep?: (type: 'fixture' | 'run', id: string) => void
  selectedItem?: string | null
  onPickItem?: (id: string) => void
  onPickRoom?: (id: string) => void
  onPickWall?: (id: string) => void
  onPickOpening?: (id: string) => void
  onPickNothing?: () => void
  onDragItem?: (id: string, at: Point) => void
  onDropItem?: () => void
  /** While walking: a press on anything asks `detail` about it. The headset shows the answer by itself. */
  /** Drawing tools, for the studio. */
  modeling?: Modeling
  selectedBlocks?: readonly string[]
  selectedMeasurement?: string | null
  onPickBlock?: (id: string, add: boolean) => void
  onPickMeasurement?: (id: string) => void
  style?: FaceStyle
  cut?: Cut | null
  /** Without perspective, so parallel edges stay parallel and sizes compare. */
  parallel?: boolean
  inspect?: { detail: (target: Target) => Detail | null; onPick: (target: Target | null) => void }
  ref?: Ref<SceneApi>
}

const SKY: Record<Daylight, { background: string; sun: string; sunPower: number; ambient: number; environment: number; angle: [number, number, number] }> = {
  day: { background: '#eceef0', sun: '#fff6e8', sunPower: 2.9, ambient: 0.28, environment: 0.42, angle: [0.55, 1.25, 0.5] },
  evening: { background: '#e9d6c4', sun: '#ffb877', sunPower: 2.6, ambient: 0.22, environment: 0.32, angle: [-1, 0.6, 0.55] },
  night: { background: '#16181d', sun: '#8fa6d8', sunPower: 0.25, ambient: 0.12, environment: 0.12, angle: [0.4, 1.2, -0.5] },
}
const LAMPS = ['pendant', 'floor-lamp', 'downlight']
const EYE = 1.6

function Lighting({ daylight, shadowMap, center, radius }: { daylight: Daylight; shadowMap: number; center: THREE.Vector3; radius: number }) {
  const { gl, scene } = useThree()
  const sky = SKY[daylight]
  const environment = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    return texture
  }, [gl])
  useEffect(() => {
    scene.environment = environment
    return () => {
      scene.environment = null
      environment.dispose()
    }
  }, [scene, environment])
  useEffect(() => {
    scene.environmentIntensity = sky.environment
  }, [scene, sky])
  const target = useMemo(() => new THREE.Object3D(), [])
  target.position.copy(center)
  const r = radius * 1.15
  return (
    <>
      <color attach="background" args={[sky.background]} />
      <ambientLight intensity={sky.ambient} />
      <primitive object={target} />
      <directionalLight
        key={`${daylight}-${Math.round(radius)}-${shadowMap}`}
        castShadow={shadowMap > 0}
        color={sky.sun}
        intensity={sky.sunPower}
        target={target}
        position={[center.x + sky.angle[0] * radius * 1.5, center.y + sky.angle[1] * radius * 1.5, center.z + sky.angle[2] * radius * 1.5]}
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-r}
        shadow-camera-right={r}
        shadow-camera-top={r}
        shadow-camera-bottom={-r}
        shadow-camera-near={0.1}
        shadow-camera-far={radius * 5}
      />
    </>
  )
}

/** Each point light costs a full pass per pixel, so only the first few shine. */
function Lamps({ floor, catalog, daylight, most }: { floor: Floor; catalog: Catalog; daylight: Daylight; most: number }) {
  if (daylight === 'day') return null
  const lamps = floor.items.flatMap((item) => {
    const shape = catalog.assets.find((a) => a.id === item.assetId)?.shape
    return shape && LAMPS.includes(shape) ? [{ item, shape }] : []
  })
  return lamps.slice(0, most).map(({ item, shape }) => (
    <pointLight
      key={item.id}
      color="#ffd9a3"
      intensity={(shape === 'downlight' ? 4 : 7) * (daylight === 'night' ? 1.5 : 0.7)}
      distance={7}
      decay={1.8}
      position={[item.x / 1000, (item.elevation + (shape === 'floor-lamp' ? item.h * 0.9 : -30)) / 1000, item.y / 1000]}
    />
  ))
}

/** Drag to look around, WASD or arrow keys to walk. Walls stop you, doorways do not. */
function WalkRig({ floor, base }: { floor: Floor; base: number }) {
  const { camera, gl, invalidate } = useThree()
  const keys = useRef(new Set<string>())
  const plan = useRef(floor)
  useEffect(() => {
    plan.current = floor
  })

  useEffect(() => {
    const start = walkStart(plan.current)
    camera.position.set(start.at.x / 1000, base + EYE, start.at.y / 1000)
    camera.rotation.order = 'YXZ'
    camera.lookAt(start.look.x / 1000, base + EYE, start.look.y / 1000)
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 68
      camera.updateProjectionMatrix()
    }
    invalidate()

    const el = gl.domElement
    let from: { pointer: number; x: number; y: number } | null = null
    const down = (e: PointerEvent) => {
      from ??= { pointer: e.pointerId, x: e.clientX, y: e.clientY }
    }
    const move = (e: PointerEvent) => {
      if (from?.pointer !== e.pointerId) return
      camera.rotation.y += (e.clientX - from.x) * 0.0035
      camera.rotation.x = Math.max(-1.2, Math.min(1.2, camera.rotation.x + (e.clientY - from.y) * 0.0035))
      from = { pointer: e.pointerId, x: e.clientX, y: e.clientY }
      invalidate()
    }
    const up = (e: PointerEvent) => {
      if (from?.pointer === e.pointerId) from = null
    }
    const held = keys.current
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog')) return
      if (!/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code) || e.metaKey || e.ctrlKey) return
      e.preventDefault()
      // Listening in the capture phase keeps a focused tab from taking the arrow keys first.
      e.stopPropagation()
      if (e.type === 'keydown') held.add(e.code)
      else held.delete(e.code)
      invalidate()
    }
    const release = () => held.clear()
    // The on-screen pad sends the same codes, so touch walks like the keyboard.
    const pad = (e: Event) => {
      const { code, on } = (e as CustomEvent<{ code: string; on: boolean }>).detail
      if (on) held.add(code)
      else held.delete(code)
      invalidate()
    }
    el.addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    addEventListener('keydown', key, true)
    addEventListener('keyup', key, true)
    addEventListener('blur', release)
    addEventListener('redroom-walk', pad)
    return () => {
      el.removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      removeEventListener('keydown', key, true)
      removeEventListener('keyup', key, true)
      removeEventListener('blur', release)
      removeEventListener('redroom-walk', pad)
      held.clear()
    }
  }, [camera, gl, invalidate, base])

  useFrame((_, delta) => {
    const held = keys.current
    if (held.size === 0) return
    watchFrame(delta)
    const step = Math.min(delta, 0.05)
    const on = (...codes: string[]) => (codes.some((c) => held.has(c)) ? 1 : 0)
    camera.rotation.y += (on('ArrowLeft') - on('ArrowRight')) * step * 1.8
    const ahead = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown')
    const side = on('KeyD') - on('KeyA')
    const [s, c] = [Math.sin(camera.rotation.y), Math.cos(camera.rotation.y)]
    const speed = 2.2 * step
    const [dx, dz] = [(-s * ahead + c * side) * speed, (-c * ahead - s * side) * speed]
    // One axis at a time, so walking into a wall at an angle slides along it.
    const free = (x: number, z: number) => canStand(plan.current, { x: x * 1000, y: z * 1000 })
    if (free(camera.position.x + dx, camera.position.z)) camera.position.x += dx
    if (free(camera.position.x, camera.position.z + dz)) camera.position.z += dz
    invalidate()
  })
  return null
}

function OrbitRig({ center, radius, enabled, homeKey }: { center: THREE.Vector3; radius: number; enabled: boolean; homeKey: string }) {
  const { camera, size, invalidate } = useThree()
  const controls = useRef<{ target: THREE.Vector3; update(): void } | null>(null)
  const home = useRef({ center, radius, size })
  /** Where the viewer stands, kept when the lens changes. */
  const facing = useRef<{ floor: string; from: THREE.Vector3 } | null>(null)
  useEffect(() => {
    home.current = { center, radius, size }
  })
  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 38
      camera.updateProjectionMatrix()
    }
    const go = (direction: THREE.Vector3) => {
      const { center: c, radius: r, size: s } = home.current
      if (camera instanceof THREE.OrthographicCamera) {
        camera.zoom = Math.min(s.width, s.height) / (r * 2.2)
        camera.updateProjectionMatrix()
      }
      const aspect = camera instanceof THREE.PerspectiveCamera ? Math.min(1, camera.aspect) : 1
      camera.position.copy(c).add(direction.normalize().multiplyScalar((r * 2.7) / aspect))
      controls.current?.target.copy(c)
      controls.current?.update()
      invalidate()
    }
    const look = (e: Event) => go(new THREE.Vector3(...VIEWS[(e as CustomEvent<ViewName>).detail]))
    go(facing.current?.floor === homeKey ? facing.current.from : new THREE.Vector3(...VIEWS.corner))
    addEventListener('redroom-look', look)
    return () => {
      removeEventListener('redroom-look', look)
      if (controls.current) facing.current = { floor: homeKey, from: camera.position.clone().sub(controls.current.target) }
    }
  }, [camera, invalidate, homeKey])
  return <OrbitControls ref={(c) => {
    controls.current = c
  }} makeDefault enabled={enabled} enableDamping={false} maxPolarAngle={Math.PI / 2} minDistance={1.5} maxDistance={radius * 8} />
}

/** Width, depth and height drawn next to the selected object. */
function SizeLabels({ item, base }: { item: PlacedItem; base: number }) {
  const [w, d, h] = [item.w / 1000, item.d / 1000, item.h / 1000]
  const label = 'pointer-events-none rounded-full bg-invert px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-on-invert tabular'
  return (
    <group position={[item.x / 1000, base + item.elevation / 1000, item.y / 1000]} rotation-y={(-item.rotation * Math.PI) / 180}>
      <Html center zIndexRange={[5, 0]} position={[0, 0, d / 2 + 0.18]}><span className={label}>{meters(item.w)}</span></Html>
      <Html center zIndexRange={[5, 0]} position={[w / 2 + 0.18, 0, 0]}><span className={label}>{meters(item.d)}</span></Html>
      <Html center zIndexRange={[5, 0]} position={[-w / 2 - 0.1, h / 2, d / 2]}><span className={label}>{meters(item.h)}</span></Html>
    </group>
  )
}

function World(props: SceneProps) {
  const { floors, floor, catalog, mode, daylight, hidden = SYSTEMS, wallLook = 'solid', selectedItem, onPickItem, onDragItem, onDropItem, modeling, selectedBlocks = [], style = 'shaded', cut = null } = props
  const { camera, gl, scene, invalidate, controls } = useThree()
  const quality = QUALITY[useQuality().tier]
  const model = useRef<THREE.Group>(null)
  const painter = useRef<((view: THREE.Camera) => void) | null>(null)
  /** The Select tool, or a view without tools: a press picks things up. */
  const picking = mode === 'orbit' && (!modeling || modeling.tool === 'select')
  const drag = useRef<{ pointer: number; id: string; grab: Point; moved: boolean; block: boolean } | null>(null)
  const active = floors.findIndex((f) => f.id === floor.id)
  const elevations = levelsOf(floors).map((l) => l.elevation / 1000)
  const base = elevations[active] ?? 0
  const bounds = floorBounds(floor)
  const center = new THREE.Vector3(bounds.center.x / 1000, base, bounds.center.y / 1000)
  const radius = Math.max(3, Math.hypot(bounds.width / 2000, bounds.height / 2000, base))

  const pick = (clientX: number, clientY: number, height = 0): Point | null => {
    const rect = gl.domElement.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera)
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(base + height)), new THREE.Vector3())
    return hit && { x: hit.x * 1000, y: hit.z * 1000 }
  }

  useEffect(() => {
    camera.layers.enable(OVERLAY)
    camera.layers.enable(CAPS)
  }, [camera])

  useImperativeHandle(props.ref, () => ({
    pick,
    picture: (size) =>
      new Promise((resolve, reject) => {
        const view = camera.clone() as THREE.PerspectiveCamera
        const shown = gl.getSize(new THREE.Vector2())
        const ratio = gl.getPixelRatio()
        if (size) {
          view.aspect = size.width / size.height
          view.updateProjectionMatrix()
          gl.setPixelRatio(1)
          gl.setSize(size.width, size.height, false)
        }
        view.layers.disable(OVERLAY)
        if (painter.current) painter.current(view)
        else gl.render(scene, view)
        gl.domElement.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made.'))), 'image/png')
        invalidate()
        if (!size) return
        gl.setPixelRatio(ratio)
        gl.setSize(shown.x, shown.y, false)
      }),
    trace: (options) => pathTrace(scene, camera as THREE.PerspectiveCamera, daylight, mode === 'walk' ? { floor, base } : null, options),
    exportModel: (file) => writeModel(model.current!, file),
    enterVr: () => enterVr(gl, 'local-floor'),
    look: (from) => void dispatchEvent(new CustomEvent('redroom-look', { detail: from })),
  }))

  const latest = useRef({ pick, onPickBlock: props.onPickBlock, onPickItem, onDragItem, onDropItem, floor })
  useEffect(() => {
    latest.current = { pick, onPickBlock: props.onPickBlock, onPickItem, onDragItem, onDropItem, floor }
    invalidate()
  })
  const orbit = controls as unknown as { enabled: boolean } | null
  useEffect(() => {
    const placeOf = (id: string) => {
      const { items } = latest.current.floor
      const item = items.find((i) => i.id === id)
      if (item) return { x: item.x, y: item.y, z: item.elevation }
      const block = blocksOf(latest.current.floor).find((b) => b.id === id)
      return block && { ...blockSize([block]).center, z: block.bottom }
    }
    const move = (e: PointerEvent) => {
      const d = drag.current
      if (d?.pointer !== e.pointerId) return
      const at = d && latest.current.pick(e.clientX, e.clientY, (placeOf(d.id)?.z ?? 0) / 1000)
      if (!at) return
      const next = subtract(at, d.grab)
      const item = placeOf(d.id)
      // A few millimetres of jitter in a click must not move anything.
      if (!d.moved && item && Math.hypot(next.x - item.x, next.y - item.y) < 60) return
      d.moved = true
      latest.current.onDragItem?.(d.id, next)
    }
    const up = (e: PointerEvent) => {
      if (drag.current?.pointer !== e.pointerId) return
      const { id, moved, block } = drag.current
      drag.current = null
      if (moved) latest.current.onDropItem?.()
      // Selecting opens the inspector, which narrows the canvas: doing it on press would shift the view under the drag.
      if (block) latest.current.onPickBlock?.(id, e.shiftKey)
      else latest.current.onPickItem?.(id)
      if (orbit) orbit.enabled = true
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
    }
  }, [orbit])

  const press = (id: string, place: Point, elevation: number, block = false) => (e: ThreeEvent<PointerEvent>) => {
    if (!picking || !onPickItem || e.button !== 0 || drag.current) return
    // A wall in front has no press handler of its own. Without this check the press would reach the furniture behind it.
    if (wallLook !== 'glass' && e.intersections[0]?.eventObject !== e.eventObject) return
    e.stopPropagation()
    const at = pick(e.clientX, e.clientY, elevation / 1000)
    if (!at) return
    drag.current = { pointer: e.pointerId, id, grab: subtract(at, place), moved: false, block }
    if (orbit) orbit.enabled = false
  }
  const lower = useMemo(() => [...floors.slice(0, active), floor], [floors, active, floor])
  const watch = useMemo(() => ({ floors, floor, hidden, wallLook, catalog, cut }), [floors, floor, hidden, wallLook, catalog, cut])
  const selected = mode === 'orbit' ? floor.items.find((i) => i.id === selectedItem) : undefined

  return (
    <>
      {props.parallel && mode === 'orbit' && <OrthographicCamera makeDefault near={-200} far={400} />}
      <Lighting daylight={daylight} shadowMap={quality.shadowMap} center={center} radius={radius} />
      {mode === 'orbit' ? <OrbitRig center={center} radius={radius} enabled homeKey={floor.id} /> : <WalkRig key={floor.id} floor={floor} base={base} />}
      <group ref={model} name="redroom">
        {floors.slice(0, active + 1).map((stored, i) => {
          // The active level may be mid-drag, so it comes from the live copy.
          const level = i === active ? floor : stored
          return (
            <group key={level.id} name={level.name} userData={{ level: level.id }} position-y={elevations[i]}>
              <FloorModel hidden={hidden} ghost={wallLook === 'glass'} floor={level} catalog={catalog} ceiling={mode === 'walk' || i < active} cutAt={wallLook === 'low' && !cut && mode === 'orbit' && i === active ? 1100 : undefined} onPickRoom={i === active && picking ? props.onPickRoom : undefined} onPickWall={i === active && picking ? props.onPickWall : undefined} onPickOpening={i === active && picking ? props.onPickOpening : undefined} />
              <MepModel floor={level} hidden={hidden} selected={props.selectedMep} onPick={i === active && picking ? props.onPickMep : undefined} />
              {level.items.filter((item) => !hidden.includes(layerOfItem(item))).map((item) => (
                <ItemModel key={item.id} userData={{ mark: { type: 'item', id: item.id } }} item={item} catalog={catalog} selected={selected?.id === item.id} onPointerDown={i === active ? press(item.id, item, item.elevation) : undefined} onClick={(e) => onPickItem && e.stopPropagation()} />
              ))}
              {!hidden.includes('blocks') && blocksOf(level).map((b) => (
                <BlockModel key={b.id} block={b} catalog={catalog} selected={mode === 'orbit' && i === active && selectedBlocks.includes(b.id)} onPointerDown={i === active && props.onPickBlock ? press(b.id, blockSize([b]).center, b.bottom, true) : undefined} />
              ))}
              {i === active && <group position-y={0}><Lamps floor={level} catalog={catalog} daylight={daylight} most={quality.lamps} /></group>}
            </group>
          )
        })}
      </group>
      {mode === 'walk' && props.inspect && <Inspecting floor={floor} base={base} model={model} detail={props.inspect.detail} onInspect={props.inspect.onPick} />}
      {mode === 'orbit' && style !== 'shaded' && <LineStyle model={model} style={style} watch={watch} painter={painter} />}
      {mode === 'orbit' && cut && <SectionCut cut={cut} floors={lower} catalog={catalog} walls={wallLook !== 'glass' && !hidden.includes('walls')} />}
      {modeling && !hidden.includes('dimensions') && <Measurements floor={floor} base={base} selected={props.selectedMeasurement ?? null} onPick={props.onPickMeasurement} />}
      {mode === 'orbit' && modeling && modeling.tool !== 'select' && <Modeler model={model} base={base} modeling={modeling} cut={cut} hiddenBlocks={hidden.includes('blocks')} hiddenWalls={hidden.includes('walls')} />}
      {selected && <SizeLabels item={selected} base={base} />}
      <mesh rotation-x={-Math.PI / 2} position={[center.x, -0.03, center.z]} receiveShadow>
        <circleGeometry args={[radius * 12, 48]} />
        <meshStandardMaterial color={daylight === 'night' ? '#1d2026' : daylight === 'evening' ? '#e2cdb9' : '#e6e7e8'} roughness={1} />
      </mesh>
    </>
  )
}

/** The whole project in 3D: orbit from outside or walk at eye height. Renders only when something changes. */
export function Scene3D(props: SceneProps) {
  const quality = QUALITY[useQuality().tier]
  return (
    <Canvas
      shadows="percentage"
      frameloop="demand"
      dpr={[1, quality.pixelRatio]}
      camera={{ fov: 38, near: 0.05, far: 400, position: [-8, 18, 16] }}
      gl={{ antialias: quality.antialias, toneMapping: THREE.ACESFilmicToneMapping }}
      onPointerMissed={() => (props.modeling?.tool ?? 'select') === 'select' && props.onPickNothing?.()}
      className="touch-none"
    >
      <World {...props} />
    </Canvas>
  )
}
