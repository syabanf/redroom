import * as THREE from 'three'
import type { Solid } from '@/domain/bim'

const M = 0.001
const UP = new THREE.Vector3(0, 1, 0)

/** A building solid as a mesh in metres. Its UVs run in metres too, so finishes keep their real size. */
export function solidGeometry(solid: Solid): THREE.BufferGeometry {
  if (solid.kind === 'tube') {
    const [a, b] = [solid.a, solid.b].map((p) => new THREE.Vector3(p.x * M, p.z * M, p.y * M)) as [THREE.Vector3, THREE.Vector3]
    const along = b.clone().sub(a)
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize())
    // Conduits thinner than this vanish when the whole building is in view.
    return new THREE.CylinderGeometry(Math.max(0.018, solid.radius * M), Math.max(0.018, solid.radius * M), along.length(), 10).applyQuaternion(turn).translate(...a.addScaledVector(along, 0.5).toArray())
  }
  const vector = (p: { x: number; y: number }) => new THREE.Vector2(p.x * M, -p.y * M)
  const shape = new THREE.Shape(solid.outline.map(vector))
  shape.holes.push(...solid.holes.map((h) => new THREE.Path(h.map(vector))))
  return new THREE.ExtrudeGeometry(shape, { depth: (solid.top - solid.bottom) * M, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, solid.bottom * M, 0)
}
