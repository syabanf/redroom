import * as THREE from 'three'

export type ModelFile = 'glb' | 'obj' | 'stl'

/** Saves a part of the scene for another program, without outlines and selection marks. */
export async function writeModel(source: THREE.Group, file: ModelFile): Promise<Blob> {
  const copy = source.clone(true)
  const helpers: THREE.Object3D[] = []
  copy.traverse((o) => {
    if (o.userData.helper) helpers.push(o)
  })
  for (const o of helpers) o.removeFromParent()
  if (file === 'glb') {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    return new Blob([(await new GLTFExporter().parseAsync(copy, { binary: true })) as ArrayBuffer], { type: 'model/gltf-binary' })
  }
  if (file === 'obj') {
    const { OBJExporter } = await import('three/examples/jsm/exporters/OBJExporter.js')
    copy.updateMatrixWorld(true)
    return new Blob([new OBJExporter().parse(copy)], { type: 'model/obj' })
  }
  const { STLExporter } = await import('three/examples/jsm/exporters/STLExporter.js')
  // Workshop programs read STL in millimetres with z up.
  copy.rotation.x = Math.PI / 2
  copy.scale.setScalar(1000)
  copy.updateMatrixWorld(true)
  return new Blob([new STLExporter().parse(copy, { binary: true })], { type: 'model/stl' })
}
