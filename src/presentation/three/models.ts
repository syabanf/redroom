import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

/** Reads a GLB and centres it on the floor, one metre per unit. */
export async function loadModel(file: Blob): Promise<THREE.Group> {
  const { scene } = await new GLTFLoader().parseAsync(await file.arrayBuffer(), '').catch(() => {
    throw new Error('The GLB file can’t be opened. Export it again as GLB without Draco compression.')
  })
  const box = new THREE.Box3().setFromObject(scene)
  if (box.isEmpty()) throw new Error('This GLB file contains no objects.')
  const center = box.getCenter(new THREE.Vector3())
  scene.position.sub(new THREE.Vector3(center.x, box.min.y, center.z))
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true
  })
  const group = new THREE.Group()
  group.add(scene)
  return group
}

export function sizeOf(group: THREE.Object3D): { w: number; d: number; h: number } {
  const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())
  return { w: Math.round(size.x * 1000), d: Math.round(size.z * 1000), h: Math.round(size.y * 1000) }
}

/** Stretches a loaded model to the size stored in the catalog. */
export function fitModel(group: THREE.Group, size: { w: number; d: number; h: number }): THREE.Group {
  const copy = group.clone()
  const own = sizeOf(group)
  copy.scale.set(size.w / (own.w || 1), size.h / (own.h || 1), size.d / (own.d || 1))
  const wrapper = new THREE.Group()
  wrapper.add(copy)
  return wrapper
}
