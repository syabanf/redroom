import * as THREE from 'three'
import { disposeCard, enterVr, headPose, vrCard, vrPointers } from '../../three/vr'
import { currentTier, QUALITY } from '../../three/quality'
import { picture } from './content'
import { LENS, SPOTS, STAND, type Spot } from './room'

type Metres = readonly [number, number, number]
/** From the scene's metres to the viewer's space, with the visitor's eyes at zero. */
const place = ([x, y, z]: Metres) => new THREE.Vector3(x - STAND.at[0], z - STAND.at[2], STAND.at[1] - y)

const AHEAD = place(STAND.look)
const START = { yaw: Math.atan2(-AHEAD.x, -AHEAD.z), pitch: Math.atan2(AHEAD.y, Math.hypot(AHEAD.x, AHEAD.z)) }
const EYE_LAYER = { left: 1, right: 2 } as const

export interface RoomScene {
  /** Turns the view by a drag in screen pixels. */
  drag(dx: number, dy: number): void
  turn(radians: number): void
  /** What stands under a point of the canvas. */
  hit(x: number, y: number): Spot | null
  enterVr(): Promise<unknown>
  /** Two pictures side by side for a phone in a viewer. A tap asks about whatever is in the middle. */
  split(on: boolean): Promise<void>
  ask(): void
  dispose(): void
}

/** The room as a sphere around the visitor, with invisible boxes where the furniture and walls stand. */
export async function openRoom(canvas: HTMLCanvasElement, mark: (spot: Spot, x: number, y: number, ahead: boolean) => void): Promise<RoomScene> {
  const load = async (name: string) => {
    const map = await new THREE.TextureLoader().loadAsync(picture(name))
    map.colorSpace = THREE.SRGBColorSpace
    map.generateMipmaps = false
    map.minFilter = THREE.LinearFilter
    return map
  }
  const leftMap = await load('room-left')
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true })
  gl.setPixelRatio(Math.min(devicePixelRatio, QUALITY[currentTier()].pixelRatio))
  const scene = new THREE.Scene()
  const room = new THREE.Group()
  scene.add(room)
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100)
  camera.rotation.order = 'YXZ'
  camera.rotation.set(START.pitch, START.yaw, 0)
  camera.layers.enable(EYE_LAYER.left)

  const ball = new THREE.SphereGeometry(50, 96, 48).scale(-1, 1, 1)
  const addEye = (map: THREE.Texture, layer: number) => {
    const mesh = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ map, toneMapped: false, depthWrite: false }))
    mesh.layers.set(layer)
    // The middle of the picture faces -x on the sphere.
    mesh.rotation.y = START.yaw - Math.PI / 2
    room.add(mesh)
  }
  addEye(leftMap, EYE_LAYER.left)
  let rightEye: Promise<void> | null = null
  const loadRight = () => (rightEye ??= load('room-right').then((map) => addEye(map, EYE_LAYER.right)))

  const boxes = new THREE.Group()
  const unseen = new THREE.MeshBasicMaterial({ visible: false })
  for (const spot of SPOTS) {
    for (const [from, to] of spot.boxes) {
      const [a, b] = [place(from), place(to)]
      const size = b.clone().sub(a)
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)), unseen)
      mesh.position.copy(a.add(b).multiplyScalar(0.5))
      mesh.userData.spot = spot
      boxes.add(mesh)
    }
  }
  room.add(boxes)

  let splitting = false
  let card: THREE.Mesh | null = null
  const eyes = [EYE_LAYER.left, EYE_LAYER.right].map((layer) => {
    const eye = new THREE.PerspectiveCamera(80, 1, 0.05, 100)
    eye.layers.enable(layer)
    return eye
  })
  const size = () => ({ width: Math.max(1, canvas.clientWidth), height: Math.max(1, canvas.clientHeight) })

  const render = () => {
    if (gl.xr.isPresenting) return
    const { width, height } = size()
    if (splitting) {
      gl.setScissorTest(true)
      eyes.forEach((eye, i) => {
        eye.aspect = width / 2 / height
        eye.updateProjectionMatrix()
        eye.quaternion.copy(camera.quaternion)
        gl.setViewport((i * width) / 2, 0, width / 2, height)
        gl.setScissor((i * width) / 2, 0, width / 2, height)
        gl.render(scene, eye)
      })
      gl.setScissorTest(false)
      return
    }
    gl.setViewport(0, 0, width, height)
    gl.render(scene, camera)
    for (const spot of SPOTS) {
      const [from, to] = spot.boxes[0]!
      const at = place(from).add(place(to)).multiplyScalar(0.5).project(camera)
      mark(spot, ((at.x + 1) / 2) * width, ((1 - at.y) / 2) * height, at.z < 1)
    }
  }
  /** The same lens as the last flight frame, so the crossfade does not jump. */
  const scale = () => {
    const { width, height } = size()
    return Math.max(width / LENS.width, height / LENS.height)
  }
  const fit = () => {
    const { width, height } = size()
    if (gl.xr.isPresenting) return
    gl.setSize(width, height, false)
    camera.aspect = width / height
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(height / 2 / (LENS.focal * scale())))
    camera.updateProjectionMatrix()
    render()
  }
  const watch = new ResizeObserver(fit)
  watch.observe(canvas)

  const look = (yaw: number, pitch: number) => {
    camera.rotation.y += yaw
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x + pitch, -1.2, 1.2)
    render()
  }
  const spotOn = (ray: THREE.Raycaster): Spot | null => {
    scene.updateMatrixWorld()
    return (ray.intersectObject(boxes)[0]?.object.userData.spot as Spot | undefined) ?? null
  }
  const showCard = (ray: THREE.Raycaster, eye: THREE.Vector3) => {
    if (card) disposeCard(card)
    card = null
    const spot = spotOn(ray)
    if (!spot) return
    card = vrCard(spot)
    card.position.copy(eye).addScaledVector(ray.ray.direction, 1.2)
    card.lookAt(eye)
    scene.add(card)
  }
  const dropCard = () => {
    if (card) disposeCard(card)
    card = null
  }

  // Without a headset the phone's own sensors turn the split view.
  const sensor = { euler: new THREE.Euler(), screen: new THREE.Quaternion(), up: new THREE.Vector3(0, 0, 1), fromBack: new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), offset: null as number | null }
  const tilt = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return
    const rad = THREE.MathUtils.degToRad
    sensor.euler.set(rad(e.beta), rad(e.alpha), -rad(e.gamma), 'YXZ')
    const turn = new THREE.Quaternion().setFromEuler(sensor.euler).multiply(sensor.fromBack).multiply(sensor.screen.setFromAxisAngle(sensor.up, -rad(screen.orientation?.angle ?? 0)))
    const facing = new THREE.Euler().setFromQuaternion(turn, 'YXZ')
    sensor.offset ??= START.yaw - facing.y
    camera.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sensor.offset).multiply(turn)
    render()
  }

  return {
    drag: (dx, dy) => look(dx / (LENS.focal * scale()), dy / (LENS.focal * scale())),
    turn: (radians) => look(radians, 0),
    hit(x, y) {
      const { width, height } = size()
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera)
      return spotOn(ray)
    },
    async enterVr() {
      const waiting = loadRight()
      const session = await enterVr(gl, 'local')
      const yaw = camera.rotation.y
      // The headset starts looking along -z, so the room turns instead of the visitor.
      room.rotation.y = -yaw
      camera.layers.disable(EYE_LAYER.left)
      const unpoint = vrPointers(gl, scene, (ray) => showCard(ray, headPose(gl).eye))
      session.addEventListener('end', () => {
        gl.setAnimationLoop(null)
        gl.xr.enabled = false
        unpoint()
        dropCard()
        room.rotation.y = 0
        room.position.set(0, 0, 0)
        camera.position.set(0, 0, 0)
        camera.rotation.set(START.pitch, yaw, 0)
        camera.layers.enable(EYE_LAYER.left)
        // Three.js puts the canvas size back in its own `end` handler, which runs around this one.
        requestAnimationFrame(fit)
      }, { once: true })
      gl.setAnimationLoop(() => {
        // The photo has one standpoint, so it moves with the head.
        room.position.copy(headPose(gl).eye)
        gl.render(scene, camera)
      })
      await waiting
    },
    async split(on) {
      if (!on) {
        removeEventListener('deviceorientation', tilt)
        splitting = false
        dropCard()
        camera.rotation.set(START.pitch, camera.rotation.y, 0)
        render()
        return
      }
      sensor.offset = null
      const sensors = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined
      await sensors?.requestPermission?.().catch(() => 'denied')
      await loadRight()
      splitting = true
      addEventListener('deviceorientation', tilt)
      render()
    },
    ask() {
      const ray = new THREE.Raycaster(new THREE.Vector3(), camera.getWorldDirection(new THREE.Vector3()))
      if (card) dropCard()
      else showCard(ray, new THREE.Vector3())
      render()
    },
    dispose() {
      watch.disconnect()
      removeEventListener('deviceorientation', tilt)
      void gl.xr.getSession()?.end()
      dropCard()
      ball.dispose()
      unseen.dispose()
      room.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        o.geometry.dispose()
        const material = o.material as THREE.MeshBasicMaterial
        material.map?.dispose()
        material.dispose()
      })
      gl.dispose()
    },
  }
}
