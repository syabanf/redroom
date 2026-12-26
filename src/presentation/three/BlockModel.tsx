import { useEffect, useMemo } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { Block } from '@/domain/blocks'
import type { Catalog } from '@/domain/catalog'
import { solidGeometry } from './solid'
import { paint, surface } from './surfaces'

/** A flat face floats this far up, so it stays visible on the surface it lies on. */
const FACE = 3

/** One modeled shape with its edges drawn, in the coordinates of its level. */
export function BlockModel({ block, catalog, selected, onPointerDown }: { block: Block; catalog: Catalog; selected: boolean; onPointerDown?: (e: ThreeEvent<PointerEvent>) => void }) {
  const { outline, holes, bottom, height, color } = block
  const parts = useMemo(() => {
    const faces = solidGeometry({ kind: 'prism', outline, holes, bottom, top: bottom + Math.max(FACE, height) })
    return { faces, edges: new THREE.EdgesGeometry(faces, 20) }
  }, [outline, holes, bottom, height])
  useEffect(() => () => {
    parts.faces.dispose()
    parts.edges.dispose()
  }, [parts])
  const finish = catalog.materials.find((m) => m.id === block.materialId)
  return (
    <group userData={{ mark: { type: 'block', id: block.id } }} onPointerDown={onPointerDown} onClick={(e) => onPointerDown && e.stopPropagation()}>
      <mesh geometry={parts.faces} material={finish ? surface(finish) : paint(color, { roughness: 0.8 })} castShadow receiveShadow />
      <lineSegments geometry={parts.edges} userData={{ helper: true }} raycast={() => null}>
        <lineBasicMaterial color={selected ? '#d10f10' : '#4a4d52'} />
      </lineSegments>
    </group>
  )
}
