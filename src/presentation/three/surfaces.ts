import * as THREE from 'three'
import type { Material, Texture } from '@/domain/catalog'

const SIZE = 512

/** Fixed pseudo-random sequence, so a floor looks the same on every load. */
function sequence(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

const shade = (color: string, amount: number) => `#${new THREE.Color(color).offsetHSL(0, 0, amount).getHexString()}`

type Painter = (c: CanvasRenderingContext2D, color: string, random: () => number) => void

const grain = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, random: () => number) => {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.fillStyle = shade(color, (random() - 0.5) * 0.07)
  c.fillRect(x, y, w, h)
  for (let i = 0; i < 14; i++) {
    c.strokeStyle = shade(color, -0.03 - random() * 0.07)
    c.globalAlpha = 0.35
    c.lineWidth = 0.6 + random() * 1.4
    const gy = y + random() * h
    c.beginPath()
    c.moveTo(x, gy)
    c.bezierCurveTo(x + w * 0.3, gy + (random() - 0.5) * 8, x + w * 0.7, gy + (random() - 0.5) * 8, x + w, gy + (random() - 0.5) * 6)
    c.stroke()
  }
  c.restore()
}

const PAINT: Partial<Record<Texture, Painter>> = {
  wood(c, color, random) {
    const rows = 8
    const h = SIZE / rows
    for (let r = 0; r < rows; r++) {
      const cut = Math.floor(random() * SIZE)
      grain(c, 0, r * h, cut, h, color, random)
      grain(c, cut, r * h, SIZE - cut, h, color, random)
      c.fillStyle = shade(color, -0.16)
      c.globalAlpha = 0.5
      c.fillRect(0, r * h, SIZE, 1.2)
      c.fillRect(cut, r * h, 1.2, h)
      c.globalAlpha = 1
    }
  },
  herringbone(c, color, random) {
    // Blocks of 1 by 4 in a repeat of 8 by 8 units.
    const u = SIZE / 8
    for (let i = -8; i < 16; i++) {
      for (let k = -2; k < 4; k++) {
        const [x, y] = [(i + k * 8) * u, i * u]
        c.save()
        grain(c, x, y, 4 * u, u, color, random)
        c.strokeStyle = shade(color, -0.16)
        c.lineWidth = 1.5
        c.strokeRect(x, y, 4 * u, u)
        c.translate(x + 5 * u, y - 3 * u)
        c.rotate(Math.PI / 2)
        grain(c, 0, 0, 4 * u, u, shade(color, -0.03), random)
        c.strokeRect(0, 0, 4 * u, u)
        c.restore()
      }
    }
  },
  tile(c, color, random) {
    c.fillStyle = color
    c.fillRect(0, 0, SIZE, SIZE)
    for (let i = 0; i < 500; i++) {
      c.fillStyle = shade(color, (random() - 0.5) * 0.06)
      c.globalAlpha = 0.35
      c.beginPath()
      c.arc(random() * SIZE, random() * SIZE, 2 + random() * 9, 0, Math.PI * 2)
      c.fill()
    }
    c.globalAlpha = 1
    c.strokeStyle = shade(color, -0.12)
    c.lineWidth = 5
    c.strokeRect(0, 0, SIZE, SIZE)
  },
  marble(c, color, random) {
    c.fillStyle = color
    c.fillRect(0, 0, SIZE, SIZE)
    for (let i = 0; i < 16; i++) {
      c.strokeStyle = shade(color, -0.1 - random() * 0.18)
      c.globalAlpha = 0.12 + random() * 0.2
      c.lineWidth = 0.6 + random() * 4
      let [x, y] = [random() * SIZE, 0]
      c.beginPath()
      c.moveTo(x, y)
      while (y < SIZE) {
        x += (random() - 0.35) * 70
        y += 20 + random() * 50
        c.lineTo(x, y)
      }
      c.stroke()
    }
    c.globalAlpha = 0.6
    c.strokeStyle = shade(color, -0.08)
    c.lineWidth = 2
    c.strokeRect(0, 0, SIZE, SIZE)
  },
  carpet(c, color, random) {
    c.fillStyle = color
    c.fillRect(0, 0, SIZE, SIZE)
    for (let i = 0; i < 16_000; i++) {
      c.fillStyle = shade(color, (random() - 0.5) * 0.16)
      c.fillRect(random() * SIZE, random() * SIZE, 2, 2)
    }
    c.strokeStyle = shade(color, -0.05)
    c.lineWidth = 2
    c.strokeRect(0, 0, SIZE, SIZE)
  },
  fabric(c, color, random) {
    c.fillStyle = color
    c.fillRect(0, 0, SIZE, SIZE)
    for (let i = 0; i < SIZE; i += 4) {
      c.fillStyle = shade(color, (random() - 0.6) * 0.09)
      c.globalAlpha = 0.5
      c.fillRect(i, 0, 2, SIZE)
      c.fillRect(0, i, SIZE, 2)
    }
  },
  slats(c, color, random) {
    grain(c, 0, 0, SIZE, SIZE, shade(color, -0.22), random)
    for (let i = 0; i < 4; i++) {
      const x = (i * SIZE) / 4
      c.fillStyle = shade(color, (random() - 0.5) * 0.05)
      c.fillRect(x, 0, SIZE * 0.17, SIZE)
      c.fillStyle = shade(color, 0.07)
      c.fillRect(x, 0, 6, SIZE)
    }
  },
}

const ROUGHNESS: Record<Texture, number> = { plain: 0.85, wood: 0.6, herringbone: 0.55, tile: 0.35, marble: 0.25, carpet: 1, slats: 0.7, fabric: 0.95 }

const cache = new Map<string, THREE.MeshStandardMaterial>()

/** A finish as a shared three.js material. Geometry UVs are in metres, so patterns keep their real size. */
export function surface(material: Pick<Material, 'texture' | 'color' | 'repeatMm'>): THREE.MeshStandardMaterial {
  const key = `${material.texture}|${material.color}|${material.repeatMm}`
  const cached = cache.get(key)
  if (cached) return cached
  const made = new THREE.MeshStandardMaterial({ color: material.color, roughness: ROUGHNESS[material.texture] })
  const paint = PAINT[material.texture]
  if (paint) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    paint(canvas.getContext('2d')!, material.color, sequence(key.length * 7919))
    const map = new THREE.CanvasTexture(canvas)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    map.repeat.setScalar(1000 / material.repeatMm)
    made.map = map
    made.color.set('#ffffff')
  }
  cache.set(key, made)
  return made
}

export const paint = (color: string, options: { roughness?: number; metalness?: number; emissive?: string; opacity?: number } = {}): THREE.MeshStandardMaterial => {
  const key = `paint|${color}|${JSON.stringify(options)}`
  const cached = cache.get(key)
  if (cached) return cached
  const { roughness = 0.7, metalness = 0, emissive, opacity } = options
  const made = new THREE.MeshStandardMaterial({ color, roughness, metalness })
  if (emissive) {
    made.emissive.set(emissive)
    made.emissiveIntensity = 1.4
  }
  if (opacity !== undefined) {
    made.transparent = true
    made.opacity = opacity
    made.depthWrite = false
  }
  cache.set(key, made)
  return made
}

/** A box whose UVs run in metres on every face. */
export function boxGeometry(w: number, h: number, d: number): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d)
  const uv = geometry.getAttribute('uv')
  const sides = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]] as const
  sides.forEach(([su, sv], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv)
  })
  return geometry
}
