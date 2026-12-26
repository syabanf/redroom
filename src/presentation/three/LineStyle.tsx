import { useEffect, useMemo, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { outlineOf } from './outline'

export type FaceStyle = 'shaded' | 'lines' | 'wire'
/** Tool previews and dimensions draw on this layer, so line styles and pictures can leave them out. */
export const OVERLAY = 1

const PAPER = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
const NOTHING = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
/** Draws the model as a line drawing: white faces that hide what is behind them, or edges only. */
export function LineStyle({ model, style, watch, painter }: { model: RefObject<THREE.Group | null>; style: Exclude<FaceStyle, 'shaded'>; watch: unknown; painter: RefObject<((view: THREE.Camera) => void) | null> }) {
  const { gl, scene, camera, invalidate } = useThree()
  const drawing = useMemo(() => {
    const sheet = new THREE.Scene()
    const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#16191d' }))
    lines.frustumCulled = false
    sheet.add(lines)
    return { sheet, lines }
  }, [])

  useEffect(() => {
    // Furniture files can arrive late, and a drag changes the model on every move.
    const build = () => {
      const all: number[] = []
      const at = new THREE.Vector3()
      model.current?.updateWorldMatrix(true, true)
      model.current?.traverseVisible((o) => {
        if (!(o instanceof THREE.Mesh) || o.userData.helper) return
        const points = outlineOf(o.geometry as THREE.BufferGeometry)
        for (let i = 0; i < points.length; i += 3) all.push(...at.fromArray(points, i).applyMatrix4(o.matrixWorld).toArray())
      })
      drawing.lines.geometry.dispose()
      drawing.lines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(all, 3))
      invalidate()
    }
    const timers = [80, 1500].map((ms) => setTimeout(build, ms))
    return () => timers.forEach(clearTimeout)
  }, [model, drawing, invalidate, watch])
  useEffect(() => () => drawing.lines.geometry.dispose(), [drawing])

  useEffect(() => {
    painter.current = (view) => {
      const { mask } = view.layers
      const { background } = scene
      const { autoClear } = gl
      view.layers.set(0)
      scene.overrideMaterial = style === 'lines' ? PAPER : NOTHING
      gl.render(scene, view)
      scene.overrideMaterial = null
      gl.autoClear = false
      gl.render(drawing.sheet, view)
      view.layers.mask = mask & ~1
      // A background would wipe the lines.
      scene.background = null
      if (view.layers.mask) gl.render(scene, view)
      scene.background = background
      view.layers.mask = mask
      gl.autoClear = autoClear
    }
    invalidate()
    return () => {
      painter.current = null
      invalidate()
    }
  }, [gl, scene, style, drawing, painter, invalidate])
  // A priority above zero hands the drawing over from the canvas.
  useFrame(() => painter.current?.(camera), 1)
  return null
}
