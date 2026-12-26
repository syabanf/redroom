import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Detail, Target } from '@/domain/detail'
import type { Floor } from '@/domain/design'
import { canStand } from '@/domain/rooms'
import { disposeCard, headPose, vrCard, vrPointers } from './vr'

/** What a group in the scene stands for. A wall names the room on each side. */
export type Mark = Exclude<Target, { type: 'wall' }> | { type: 'wall'; id: string; front: string | null; back: string | null }

/** The nearest marked thing on the ray. Unmarked meshes, such as pipes, let it through. */
function targetOn(ray: THREE.Raycaster, root: THREE.Object3D): Target | null {
  for (const hit of ray.intersectObject(root, true)) {
    let object: THREE.Object3D | null = hit.object
    while (object && !object.userData.mark) object = object.parent
    const mark = object?.userData.mark as Mark | undefined
    if (!mark) continue
    if (mark.type !== 'wall') return mark
    // A wall span looks along -z, so its back faces +z. The narrow faces around an opening belong to either room.
    const side = hit.face?.normal.z ?? 0
    return { type: 'wall', id: mark.id, roomId: side > 0.5 ? mark.back : side < -0.5 ? mark.front : (mark.front ?? mark.back) }
  }
  return null
}

const TURN = Math.PI / 6

/** Click, tap or pull the trigger on anything to ask about it. In a headset the answer hangs in the room and the sticks walk. */
export function Inspecting({ floor, base, model, onInspect, detail }: { floor: Floor; base: number; model: React.RefObject<THREE.Group | null>; onInspect: (target: Target | null) => void; detail: (target: Target) => Detail | null }) {
  const { gl, camera, scene, invalidate } = useThree()
  const rig = useRef<THREE.Group | null>(null)
  const turned = useRef(false)
  const latest = useRef({ onInspect, detail, floor })
  useEffect(() => {
    latest.current = { onInspect, detail, floor }
  })

  useEffect(() => {
    const el = gl.domElement
    let from: { x: number; y: number } | null = null
    const down = (e: PointerEvent) => {
      from = { x: e.clientX, y: e.clientY }
    }
    const up = (e: PointerEvent) => {
      // A drag looks around. Only a still press asks.
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5 || !model.current) return
      const box = el.getBoundingClientRect()
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera)
      latest.current.onInspect(targetOn(ray, model.current))
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointerup', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointerup', up)
    }
  }, [gl, camera, model])

  useEffect(() => {
    let leave = () => {}
    const start = () => {
      const pose = { position: camera.position.clone(), rotation: camera.rotation.clone(), parent: camera.parent }
      const feet = new THREE.Group()
      feet.position.set(camera.position.x, base, camera.position.z)
      feet.rotation.y = camera.rotation.y
      scene.add(feet)
      feet.add(camera)
      rig.current = feet
      let card: THREE.Mesh | null = null
      const unpoint = vrPointers(gl, feet, (ray) => {
        if (card) disposeCard(card)
        card = null
        const target = model.current && targetOn(ray, model.current)
        const answer = target && latest.current.detail(target)
        if (!answer) return
        card = vrCard(answer)
        const { eye } = headPose(gl)
        card.position.copy(eye).addScaledVector(ray.ray.direction, 1.1)
        card.position.y = Math.max(card.position.y, eye.y - 0.4)
        card.lookAt(eye)
        scene.add(card)
      })
      leave = () => {
        leave = () => {}
        if (card) disposeCard(card)
        unpoint()
        rig.current = null
        if (pose.parent) pose.parent.add(camera)
        else feet.remove(camera)
        scene.remove(feet)
        // Back on the screen, the walk goes on from where the headset stood.
        camera.position.set(feet.position.x, pose.position.y, feet.position.z)
        camera.rotation.copy(pose.rotation)
        invalidate()
      }
    }
    const end = () => leave()
    gl.xr.addEventListener('sessionstart', start)
    gl.xr.addEventListener('sessionend', end)
    return () => {
      gl.xr.removeEventListener('sessionstart', start)
      gl.xr.removeEventListener('sessionend', end)
      leave()
      void gl.xr.getSession()?.end()
    }
  }, [gl, camera, scene, invalidate, base, model])

  useFrame((_, delta) => {
    const feet = rig.current
    const session = gl.xr.getSession()
    if (!feet || !session) return
    const stick = (hand: XRHandedness) => {
      const axes = [...session.inputSources].find((s) => s.handedness === hand)?.gamepad?.axes
      return { x: axes?.[2] ?? 0, y: axes?.[3] ?? 0 }
    }
    const walk = stick('left')
    const turn = stick('right').x
    if (Math.hypot(walk.x, walk.y) > 0.15) {
      const { eye, ahead } = headPose(gl)
      ahead.setY(0).normalize()
      const move = ahead.clone().multiplyScalar(-walk.y).add(new THREE.Vector3(-ahead.z, 0, ahead.x).multiplyScalar(walk.x)).multiplyScalar(2 * Math.min(delta, 0.05))
      const free = (x: number, z: number) => canStand(latest.current.floor, { x: x * 1000, y: z * 1000 })
      if (free(eye.x + move.x, eye.z)) feet.position.x += move.x
      if (free(eye.x, eye.z + move.z)) feet.position.z += move.z
    }
    if (Math.abs(turn) < 0.4) turned.current = false
    else if (Math.abs(turn) > 0.7 && !turned.current) {
      turned.current = true
      feet.rotation.y -= Math.sign(turn) * TURN
    }
  })
  return null
}
