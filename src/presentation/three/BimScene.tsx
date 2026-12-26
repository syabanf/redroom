import { useEffect, useMemo } from 'react'
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber'
import { GizmoHelper, GizmoViewcube, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { BimElement, BimModel } from '@/domain/bim'
import type { Point3 } from '@/domain/geometry'
import type { CutPlane } from '@/domain/section'
import { elementColor } from '../ui/elementColor'
import { Caps } from './SectionCut'
import { solidGeometry } from './solid'

const M = 0.001
/** `white` is a paper model with black edges. `services` leaves the building as thin lines around the coloured pipes. */
export type BimLook = 'white' | 'colour' | 'services'

const FACE = { white: '#ffffff', selected: '#d10f10' }
const isService = (e: BimElement) => e.category === 'pipe' || e.category === 'fixture'

function ElementModel({ element, look, selected, planes, onPick }: { element: BimElement; look: BimLook; selected: boolean; planes: THREE.Plane[]; onPick: (id: string) => void }) {
  const parts = useMemo(() => element.solids.map((s) => {
    const faces = solidGeometry(s)
    return { faces, edges: s.kind === 'tube' ? null : new THREE.EdgesGeometry(faces, 20) }
  }), [element])
  useEffect(() => () => {
    for (const p of parts) {
      p.faces.dispose()
      p.edges?.dispose()
    }
  }, [parts])
  const service = isService(element)
  const wire = look === 'services' && !service && !selected
  const color = selected ? FACE.selected : look === 'colour' || service ? elementColor(element) : FACE.white
  const pick = (e: ThreeEvent<MouseEvent>) => {
    // The ray also meets the half that the section hides.
    if (e.delta > 4 || planes.some((p) => p.distanceToPoint(e.point) < 0)) return
    e.stopPropagation()
    onPick(element.id)
  }
  return parts.map(({ faces, edges }, i) => (
    <group key={i}>
      {!wire && (
        <mesh geometry={faces} onClick={pick}>
          <meshLambertMaterial color={color} side={THREE.DoubleSide} clippingPlanes={planes} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} transparent={element.category === 'window'} opacity={element.category === 'window' ? 0.5 : 1} />
        </mesh>
      )}
      {edges && (
        <lineSegments geometry={edges}>
          <lineBasicMaterial color={wire ? '#8b95a5' : '#16191d'} transparent={wire} opacity={wire ? 0.55 : 1} clippingPlanes={planes} />
        </lineSegments>
      )}
    </group>
  ))
}

/** Frames the whole building from its front right corner, as an axonometric drawing. */
function Rig({ model }: { model: BimModel }) {
  const { camera, size, controls, invalidate } = useThree()
  const { bounds, top } = model
  const center = useMemo(() => new THREE.Vector3(bounds.center.x * M, (top / 2) * M, bounds.center.y * M), [bounds, top])
  const reach = Math.max(2, Math.hypot(bounds.width, bounds.height, top) * M)
  useEffect(() => {
    camera.position.copy(center).add(new THREE.Vector3(1, 1, 1.25).normalize().multiplyScalar(reach * 3))
    camera.zoom = Math.min(size.width / 1.05, size.height / 0.8) / reach
    camera.updateProjectionMatrix()
    const orbit = controls as unknown as { target: THREE.Vector3; update(): void } | null
    orbit?.target.copy(center)
    orbit?.update()
    invalidate()
  }, [camera, controls, center, reach, size.width, size.height, invalidate])
  return <OrbitControls makeDefault enableDamping={false} />
}

/** The building model as a technical 3D view, optionally opened by a section. */
export function BimScene({ model, elements, look, plane, selected, marker, onPick }: { model: BimModel; elements: readonly BimElement[]; look: BimLook; plane: CutPlane | null; selected: ReadonlySet<string>; marker: Point3 | null; onPick: (id: string | null) => void }) {
  const planes = useMemo(() => (plane ? [new THREE.Plane(new THREE.Vector3(plane.look.x, 0, plane.look.y), -plane.at * (plane.look.x + plane.look.y) * M)] : []), [plane])
  return (
    <Canvas orthographic flat frameloop="demand" dpr={[1, 2]} camera={{ near: -200, far: 500, position: [10, 10, 12] }} gl={{ antialias: true, alpha: true, localClippingEnabled: true }} onPointerMissed={() => onPick(null)} className="touch-none">
      <ambientLight intensity={2.3} />
      <directionalLight position={[4, 9, 6]} intensity={1.3} />
      <Rig model={model} />
      {elements.map((e) => <ElementModel key={e.id} element={e} look={look} selected={selected.has(e.id)} planes={planes} onPick={onPick} />)}
      {plane && look !== 'services' && <Caps elements={elements.filter((e) => !isService(e))} plane={plane} />}
      {marker && (
        <mesh position={[marker.x * M, marker.z * M, marker.y * M]} renderOrder={9}>
          <sphereGeometry args={[0.12, 16, 12]} />
          <meshBasicMaterial color={FACE.selected} depthTest={false} transparent opacity={0.8} />
        </mesh>
      )}
      <GizmoHelper alignment="top-right" margin={[62, 62]}>
        <GizmoViewcube faces={['Right', 'Left', 'Top', 'Bottom', 'Front', 'Back']} color="#f3eeea" textColor="#16191d" strokeColor="#8b95a5" hoverColor="#fbd5d6" />
      </GizmoHelper>
    </Canvas>
  )
}
