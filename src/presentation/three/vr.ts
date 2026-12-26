import * as THREE from 'three'
import type { Detail } from '@/domain/detail'

/** Whether this browser can drive a headset. Only secure pages (https or localhost) get an answer of true. */
export const canEnterVr = async () => (await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)) ?? false

/** Call it straight from a click: browsers refuse a session that a person did not ask for. */
export async function enterVr(gl: THREE.WebGLRenderer, space: 'local' | 'local-floor') {
  const session = await navigator.xr!.requestSession('immersive-vr', { optionalFeatures: [space] })
  gl.xr.enabled = true
  gl.xr.setReferenceSpaceType(space)
  await gl.xr.setSession(session)
  return session
}

/** Where the headset is and looks. Three.js keeps its pose in the world matrix alone, so `getWorldPosition` would answer zero. */
export function headPose(gl: THREE.WebGLRenderer) {
  const { matrixWorld } = gl.xr.getCamera()
  return { eye: new THREE.Vector3().setFromMatrixPosition(matrixWorld), ahead: new THREE.Vector3().setFromMatrixColumn(matrixWorld, 2).negate() }
}

const CARD = { width: 640, pad: 40, row: 46 }

/** Draws a card as a panel that hangs in the room. */
export function vrCard({ kind, title, color, rows, price }: Detail): THREE.Mesh {
  const height = CARD.pad * 2 + 110 + rows.length * CARD.row + (price ? 96 : 0)
  const canvas = document.createElement('canvas')
  canvas.width = CARD.width
  canvas.height = height
  const pen = canvas.getContext('2d')!
  const right = CARD.width - CARD.pad
  const text = (value: string, x: number, y: number, font: string, fill: string, align: CanvasTextAlign = 'left') => {
    pen.font = `${font} "DM Sans Variable", sans-serif`
    pen.fillStyle = fill
    pen.textAlign = align
    pen.fillText(value, x, y, align === 'right' ? 380 : right - x)
  }
  pen.fillStyle = '#ffffff'
  pen.beginPath()
  pen.roundRect(0, 0, CARD.width, height, 36)
  pen.fill()
  if (color) {
    pen.fillStyle = color
    pen.beginPath()
    pen.roundRect(right - 64, CARD.pad, 64, 64, 16)
    pen.fill()
  }
  text(kind, CARD.pad, CARD.pad + 24, '500 24px', '#5f5852')
  text(title, CARD.pad, CARD.pad + 68, '700 36px', '#16191d')
  rows.forEach(([label, value], i) => {
    const y = CARD.pad + 124 + i * CARD.row
    text(label, CARD.pad, y, '400 24px', '#5f5852')
    text(value, right, y, '600 24px', '#16191d', 'right')
  })
  if (price) {
    text(price.label, CARD.pad, height - CARD.pad - 48, '400 22px', '#5f5852')
    text(price.value, CARD.pad, height - CARD.pad, '700 40px', '#d10f10')
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.64, (0.64 * height) / CARD.width), new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, toneMapped: false }))
  panel.renderOrder = 10
  return panel
}

export function disposeCard(panel: THREE.Mesh) {
  const material = panel.material as THREE.MeshBasicMaterial
  panel.removeFromParent()
  panel.geometry.dispose()
  material.map?.dispose()
  material.dispose()
}

/** Adds a pointing beam to both controllers. `onSelect` gets the ray each time a trigger is pulled. */
export function vrPointers(gl: THREE.WebGLRenderer, parent: THREE.Object3D, onSelect: (ray: THREE.Raycaster) => void) {
  const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -4)])
  const material = new THREE.LineBasicMaterial({ color: '#d10f10' })
  const hands = [0, 1].map((i) => {
    const hand = gl.xr.getController(i)
    const beam = new THREE.Line(geometry, material)
    const select = () => {
      const ray = new THREE.Raycaster()
      const turn = new THREE.Matrix4().extractRotation(hand.matrixWorld)
      ray.ray.origin.setFromMatrixPosition(hand.matrixWorld)
      ray.ray.direction.set(0, 0, -1).applyMatrix4(turn)
      onSelect(ray)
    }
    hand.add(beam)
    hand.addEventListener('select', select)
    parent.add(hand)
    return { hand, beam, select }
  })
  return () => {
    for (const { hand, beam, select } of hands) {
      hand.removeEventListener('select', select)
      hand.remove(beam)
      parent.remove(hand)
    }
    geometry.dispose()
    material.dispose()
  }
}
