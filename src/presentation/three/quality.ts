import { useSyncExternalStore } from 'react'
import { rateDevice, stepDown, TIERS, type DeviceFacts, type Rating, type Tier } from '@/domain/device'

/** What each tier spends on the live 3D view. `samples` is where the render page starts. */
export const QUALITY: Record<Tier, { pixelRatio: number; antialias: boolean; shadowMap: number; lamps: number; samples: string }> = {
  light: { pixelRatio: 1, antialias: false, shadowMap: 0, lamps: 3, samples: '0' },
  standard: { pixelRatio: 1.5, antialias: true, shadowMap: 1024, lamps: 6, samples: '64' },
  high: { pixelRatio: 2, antialias: true, shadowMap: 2048, lamps: 10, samples: '256' },
}

interface State {
  choice: 'auto' | Tier
  facts: DeviceFacts
  rating: Rating
}

const KEY = 'redroom-quality'
const SHADER = `precision highp float; uniform float n; void main() {
  vec3 p = vec3(gl_FragCoord.xy * .001, n);
  for (int i = 0; i < 160; i++) p = fract(sin(p.yzx * 1.7 + p) * 1.3) + p * .1;
  gl_FragColor = vec4(p, 1.);
}`

/** Lets the graphics chip draw a costly picture and times it. A small picture goes first, so a slow chip is never stuck on the large one. */
function measure(): Pick<DeviceFacts, 'gpu' | 'testMs'> {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { powerPreference: 'high-performance' })
  if (!gl) return { gpu: null, testMs: null }
  const gpu = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, SHADER]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const pixel = new Uint8Array(4)
  const time = (size: number, runs: number) => {
    canvas.width = canvas.height = size
    gl.viewport(0, 0, size, size)
    // The best run counts: other programs can only make it slower.
    return Math.min(...Array.from({ length: runs }, (_, i) => {
      const start = performance.now()
      gl.uniform1f(gl.getUniformLocation(program, 'n'), i)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      // Reading a pixel waits until the picture is finished.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      return performance.now() - start
    }))
  }
  const small = time(256, 3)
  const testMs = small > 12 ? small * 16 : time(1024, 5)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return { gpu, testMs: Math.round(testMs * 10) / 10 }
}

function probe(): Pick<State, 'facts' | 'rating'> {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory
  const facts = { ...measure(), cores: navigator.hardwareConcurrency || 4, memoryGb: memory ?? null }
  return { facts, rating: rateDevice(facts) }
}

let state: State | null = null
const listeners = new Set<() => void>()

function read(): State {
  if (state) return state
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null
    if (saved && TIERS.includes(saved.rating?.tier) && saved.facts && (saved.choice === 'auto' || TIERS.includes(saved.choice))) return (state = saved)
  } catch {
    // Blocked storage or a broken record: measure again.
  }
  return write({ choice: 'auto', ...probe() })
}

function write(next: State): State {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // The rating then lasts for this page only.
  }
  for (const listener of listeners) listener()
  return next
}

const tierOf = ({ choice, rating }: State) => (choice === 'auto' ? rating.tier : choice)

/** The tier of this computer, measured on first use and kept in this browser. */
export const currentTier = () => tierOf(read())
export const chooseTier = (choice: State['choice']) => void write({ ...read(), choice })
export const measureAgain = () => void write({ choice: 'auto', ...probe() })

const SLOW_FPS = 22
const WATCHED = 45
let frames: number[] = []

/** Takes the seconds of each frame of a walk. A steady stutter lowers the automatic tier by one. */
export function watchFrame(seconds: number) {
  if (read().choice !== 'auto') return
  // A pause between two walks is no slow frame.
  if (seconds > 0.5) return
  frames.push(seconds)
  if (frames.length < WATCHED) return
  const middle = [...frames].sort((a, b) => a - b)[Math.floor(WATCHED / 2)]!
  frames = []
  const lower = 1 / middle < SLOW_FPS && stepDown(read().rating, 1 / middle)
  if (lower) write({ ...read(), rating: lower })
}

export function useQuality() {
  const now = useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, read)
  return { ...now, tier: tierOf(now) }
}
