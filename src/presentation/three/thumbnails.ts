import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { disposeGroup } from './furniture'

let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | undefined

/** One small off-screen renderer draws every catalog picture, so the page never runs out of WebGL contexts. */
function open() {
  if (studio) return studio
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(240, 240)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.75
  const key = new THREE.DirectionalLight('#fff4e6', 2)
  key.position.set(2, 4, 3)
  scene.add(key)
  studio = { renderer, scene, camera: new THREE.PerspectiveCamera(28, 1, 0.01, 100) }
  return studio
}

const pictures = new Map<string, string>()

export async function thumbnail(key: string, build: () => Promise<THREE.Group>): Promise<string> {
  const known = pictures.get(key)
  if (known) return known
  const group = await build()
  const { renderer, scene, camera } = open()
  const ball = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere())
  const reach = ball.radius / Math.sin((camera.fov * Math.PI) / 360)
  camera.position.copy(ball.center).add(new THREE.Vector3(0.62, 0.5, 1).normalize().multiplyScalar(reach * 1.02))
  camera.lookAt(ball.center)
  scene.add(group)
  renderer.render(scene, camera)
  scene.remove(group)
  disposeGroup(group)
  const url = renderer.domElement.toDataURL('image/webp', 0.9)
  pictures.set(key, url)
  return url
}
