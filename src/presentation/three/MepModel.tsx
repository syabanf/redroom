import { useMemo } from 'react'
import * as THREE from 'three'
import type { Floor } from '@/domain/design'
import { distance, type Point } from '@/domain/geometry'
import type { LayerId } from '@/domain/layers'
import { mepOf, networkOf, portOf, systemsOf } from '@/domain/mep'
import { FIXTURES, SYSTEMS } from '@/domain/mepCatalog'
import { SYSTEM_COLOR } from '../ui/systemColor'
import { paint } from './surfaces'

const M = 0.001
const UP = new THREE.Vector3(0, 1, 0)
const TUBE = new THREE.CylinderGeometry(1, 1, 1, 12)
const JOINT = new THREE.SphereGeometry(1, 12, 8)
const BODY = new THREE.BoxGeometry(1, 1, 1)

const at = (p: Point, height: number) => new THREE.Vector3(p.x * M, height * M, p.y * M)

function Tube({ from, to, radius, material }: { from: THREE.Vector3; to: THREE.Vector3; radius: number; material: THREE.Material }) {
  const along = to.clone().sub(from)
  const length = along.length()
  if (length < 0.001) return null
  return (
    <>
      <mesh geometry={TUBE} material={material} position={from.clone().addScaledVector(along, 0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(UP, along.normalize())} scale={[radius, length, radius]} />
      {[from, to].map((p, i) => <mesh key={i} geometry={JOINT} material={material} position={p} scale={radius * 1.35} />)}
    </>
  )
}

/** Pipes and cables at their real height and diameter, with a vertical drop to each fixture. */
export function MepModel({ floor, hidden, selected, onPick }: { floor: Floor; hidden: readonly LayerId[]; selected?: string | null; onPick?: (type: 'fixture' | 'run', id: string) => void }) {
  const mep = mepOf(floor)
  const shown = SYSTEMS.filter((s) => !hidden.includes(s))
  const networks = useMemo(() => new Map(SYSTEMS.map((s) => [s, networkOf(mepOf(floor), s)])), [floor])
  return (
    <group name="MEP">
      {shown.map((system) => {
        const material = paint(SYSTEM_COLOR[system], { roughness: 0.45 })
        const { edges } = networks.get(system)!
        const ports = mep.points.filter((p) => system in FIXTURES[p.kind].ports).map((p) => ({ height: p.height, port: portOf(p, system) }))
        return edges.map((e, i) => {
          const radius = Math.max(0.012, (e.size.diameter * M) / 2) * (selected === e.run.id ? 1.7 : 1)
          return (
            <group key={`${system}-${i}`} onClick={(ev) => {
              if (ev.delta > 4 || !onPick) return
              ev.stopPropagation()
              onPick('run', e.run.id)
            }}>
              <Tube from={at(e.a, e.run.height)} to={at(e.b, e.run.height)} radius={radius} material={material} />
              {ports.filter((p) => [e.a, e.b].some((end) => distance(end, p.port) < 2)).map((p, k) => <Tube key={k} from={at(p.port, e.run.height)} to={at(p.port, p.height)} radius={radius} material={material} />)}
            </group>
          )
        })
      })}
      {mep.points.map((p) => {
        const system = systemsOf(p.kind).find((s) => shown.includes(s))
        if (!system) return null
        const [w, d, h] = FIXTURES[p.kind].size
        // Risers stand on the floor. Everything else is centred on its connection.
        const y = h > 1000 ? h / 2 : p.height
        return (
          <mesh key={p.id} geometry={BODY} material={paint(selected === p.id ? '#d10f10' : '#e8ebef', { roughness: 0.4, emissive: p.kind === 'lamp' ? '#ffdf9e' : undefined })} position={at(p, y)} scale={[w * M, h * M, d * M]} onClick={(e) => {
            if (e.delta > 4 || !onPick) return
            e.stopPropagation()
            onPick('fixture', p.id)
          }} />
        )
      })}
    </group>
  )
}
