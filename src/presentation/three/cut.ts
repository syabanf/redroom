import * as THREE from 'three'

/** Render layer of the cut faces, so they stay black in the line styles. */
export const CAPS = 2

/** A cut through the live model. `at` is in millimetres, and `flip` keeps the other half. */
export interface Cut {
  axis: 'x' | 'y' | 'z'
  at: number
  flip: boolean
}

export const planeOfCut = ({ axis, at, flip }: Cut) => {
  const side = flip ? 1 : -1
  return new THREE.Plane(new THREE.Vector3(axis === 'x' ? side : 0, axis === 'z' ? side : 0, axis === 'y' ? side : 0), -at / 1000 * side)
}
