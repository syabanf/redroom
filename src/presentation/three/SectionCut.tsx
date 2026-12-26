import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { buildModel, type BimElement } from '@/domain/bim'
import type { Catalog } from '@/domain/catalog'
import type { Floor } from '@/domain/design'
import { sectionOf, type CutPlane } from '@/domain/section'
import { CAPS, planeOfCut, type Cut } from './cut'
import { solidGeometry } from './solid'

const M = 0.001

/** Black faces where a vertical plane slices walls and slabs. `inset` moves them into the half that stays. */
export function Caps({ elements, plane, inset = -1, layer = 0 }: { elements: readonly BimElement[]; plane: CutPlane; inset?: number; layer?: number }) {
  const { look, right } = plane
  const at = (plane.at * (look.x + look.y) + inset) * M
  const turn = Math.atan2(-look.x, -look.y)
  return sectionOf(elements, plane).flatMap(({ element, cut }) => cut.map((r, i) => {
    const [along, height] = [((r.from + r.to) / 2) * M, ((r.bottom + r.top) / 2) * M]
    return (
      <mesh key={`${element.id}-${i}`} position={[right.x * along + look.x * at, height, right.y * along + look.y * at]} rotation-y={turn} layers={layer} raycast={() => null}>
        <planeGeometry args={[(r.to - r.from) * M, (r.top - r.bottom) * M]} />
        <meshBasicMaterial color={element.category === 'furniture' ? '#8b95a5' : '#16191d'} side={THREE.DoubleSide} />
      </mesh>
    )
  }))
}

function FlatCaps({ elements, at }: { elements: readonly BimElement[]; at: number }) {
  const geometry = useMemo(() => elements.flatMap((e) => e.solids.flatMap((s) => (s.kind === 'prism' && s.bottom < at && s.top > at ? [solidGeometry({ ...s, bottom: at - 1, top: at })] : []))), [elements, at])
  useEffect(() => () => geometry.forEach((g) => g.dispose()), [geometry])
  return geometry.map((g, i) => <mesh key={i} geometry={g} layers={CAPS} raycast={() => null}><meshBasicMaterial color="#16191d" side={THREE.DoubleSide} /></mesh>)
}

/** Hides everything on one side of a plane and blackens what the plane slices. */
export function SectionCut({ cut, floors, catalog, walls }: { cut: Cut; floors: readonly Floor[]; catalog: Catalog; walls: boolean }) {
  const { gl, invalidate } = useThree()
  const elements = useMemo(() => buildModel({ floors: [...floors] }, catalog).elements.filter((e) => ['slab', 'shape', ...(walls ? ['wall'] : [])].includes(e.category)), [floors, catalog, walls])
  useEffect(() => {
    gl.clippingPlanes = [planeOfCut(cut)]
    invalidate()
    return () => {
      gl.clippingPlanes = []
      invalidate()
    }
  }, [gl, cut, invalidate])
  const side = cut.flip ? 1 : -1
  if (cut.axis === 'z') return <FlatCaps elements={elements} at={cut.at + side * 2} />
  const look = cut.axis === 'x' ? { x: side, y: 0 } : { x: 0, y: side }
  return <Caps elements={elements} plane={{ look, right: { x: -look.y, y: look.x }, at: cut.at }} inset={2} layer={CAPS} />
}
