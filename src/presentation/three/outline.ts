import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** Straight edges of soft-cornered boxes. Their corners are too round for the edge finder. */
const boxes = new WeakMap<THREE.BufferGeometry, number[]>()
const known = new WeakMap<THREE.BufferGeometry, readonly number[]>()

/** The box around a soft-cornered part, as lines in the space of the furniture it belongs to. */
export function softBox({ geometry, matrix }: THREE.Mesh): number[] {
  if (!(geometry instanceof RoundedBoxGeometry)) return []
  const { width, height, depth } = geometry.parameters
  return Array.from(new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depth)).applyMatrix4(matrix).getAttribute('position').array)
}
export const noteSoftBoxes = (merged: THREE.BufferGeometry, lines: number[]) => void boxes.set(merged, lines)

/** Corner points of the lines that draw a mesh, two per line. */
export function outlineOf(geometry: THREE.BufferGeometry): readonly number[] {
  const lines = known.get(geometry) ?? [...new THREE.EdgesGeometry(geometry, 25).getAttribute('position').array, ...(boxes.get(geometry) ?? [])]
  known.set(geometry, lines)
  return lines
}
