import * as THREE from 'three'
import type { Floor } from '@/domain/design'
import { add, contains, normalOf, scale, unit } from '@/domain/geometry'
import { analyzeFloor } from '@/domain/rooms'
import type { Daylight } from './Scene3D'

export interface TraceOptions {
  canvas: HTMLCanvasElement
  width: number
  height: number
  samples: number
  signal: AbortSignal
  /** 0 to 1, or null while the scene is being prepared. */
  onProgress: (done: number | null) => void
}

export const canTrace = () => 'gpu' in navigator

/** `window` is the strength of the sky light behind each window, `indoors` the camera exposure inside a room. */
const SKY: Record<Daylight, { top: string; bottom: string; power: number; window: number; indoors: number }> = {
  day: { top: '#bcd7ff', bottom: '#f3efe8', power: 1.1, window: 3.6, indoors: 1.8 },
  evening: { top: '#7d86b8', bottom: '#ffbf8a', power: 0.7, window: 1.8, indoors: 1.1 },
  night: { top: '#0b1022', bottom: '#1c2236', power: 0.5, window: 0.15, indoors: 0.45 },
}

/**
 * Random rays seldom find a window, which leaves a room dark and grainy.
 * A light panel just inside each window brings the same sky in directly.
 */
function windowLights(floor: Floor, base: number, daylight: Daylight): THREE.RectAreaLight[] {
  const { rooms } = analyzeFloor(floor)
  return floor.openings.flatMap((o) => {
    const wall = floor.walls.find((w) => w.id === o.wallId)
    if (!wall || o.type !== 'window') return []
    const along = unit(wall.a, wall.b)
    const middle = add(wall.a, scale(along, o.at))
    const side = [1, -1].map((s) => scale(normalOf(along), s)).filter((n) => rooms.some((r) => contains(r.outline, add(middle, scale(n, wall.thickness / 2 + 200)))))
    // A window between two rooms has no sky behind it.
    if (side.length !== 1) return []
    const light = new THREE.RectAreaLight(new THREE.Color(SKY[daylight].top).lerp(new THREE.Color(SKY[daylight].bottom), 0.6), SKY[daylight].window, o.width / 1000, o.height / 1000)
    const at = add(middle, scale(side[0]!, wall.thickness / 2 + 30))
    const inside = add(at, scale(side[0]!, 1000))
    const y = base + (o.sill + o.height / 2) / 1000
    light.position.set(at.x / 1000, y, at.y / 1000)
    light.lookAt(inside.x / 1000, y, inside.y / 1000)
    light.visibleToCameraRays = false
    return [light]
  })
}

/**
 * Follows light rays through the scene until the picture settles, so shadows, reflections
 * and the light that bounces off walls come out as in a photo. The library is large and loads on first use.
 */
export async function pathTrace(source: THREE.Scene, view: THREE.PerspectiveCamera, daylight: Daylight, room: { floor: Floor; base: number } | null, options: TraceOptions): Promise<Blob> {
  const { canvas, width, height, samples, signal, onProgress } = options
  onProgress(null)
  const [{ WebGPURenderer }, { WebGPUPathTracer }, { GradientEquirectTexture }] = await Promise.all([import('three/webgpu'), import('three-gpu-pathtracer/webgpu'), import('three-gpu-pathtracer')])

  // A copy, because the live view keeps its own sky and selection outline.
  const scene = source.clone()
  const helpers: THREE.Object3D[] = []
  scene.traverse((o) => {
    if (o.userData.helper) helpers.push(o)
    if (o instanceof THREE.DirectionalLight) o.target.updateMatrixWorld()
  })
  for (const helper of helpers) helper.removeFromParent()
  const sky = new GradientEquirectTexture(64)
  sky.topColor.set(SKY[daylight].top)
  sky.bottomColor.set(SKY[daylight].bottom)
  sky.update()
  scene.environment = sky
  scene.environmentIntensity = SKY[daylight].power
  if (room) scene.add(...windowLights(room.floor, room.base, daylight))
  scene.updateMatrixWorld(true)
  const camera = view.clone()
  camera.aspect = width / height
  camera.updateProjectionMatrix()

  const renderer = new WebGPURenderer({ canvas, antialias: false })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = room ? SKY[daylight].indoors : 1
  renderer.setPixelRatio(1)
  renderer.setSize(width, height, false)
  await renderer.init()
  const tracer = new WebGPUPathTracer(renderer)
  try {
    tracer.maxBounces = 6
    tracer.maxSamples = samples
    tracer.renderDelay = 0
    tracer.fadeDuration = 0
    tracer.dynamicLowRes = false
    tracer.clampIndirect = 8
    await tracer.setScene(scene, camera)
    while (!tracer.complete) {
      signal.throwIfAborted()
      tracer.renderSample()
      const { avg } = await tracer.getSampleCountsAsync()
      onProgress(Math.min(1, avg / samples))
      await new Promise(requestAnimationFrame)
    }
    tracer.renderSample()
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made.'))), 'image/png'))
  } finally {
    tracer.dispose()
    sky.dispose()
    renderer.dispose()
  }
}
