import { useEffect, useMemo, useState, type ComponentProps } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Catalog } from '@/domain/catalog'
import type { PlacedItem } from '@/domain/design'
import { finishFor } from '@/domain/estimate'
import { useServices } from '../hooks/useServices'
import { buildAsset, buildCabinetModel, disposeGroup } from './furniture'
import { fitModel, loadModel } from './models'

const loaded = new Map<string, Promise<THREE.Group | null>>()

/** The stored GLB of an asset, or null while it loads and when the file is gone. */
function useModel(modelId: string | null): THREE.Group | null {
  const { files } = useServices()
  const invalidate = useThree((s) => s.invalidate)
  const [model, setModel] = useState<THREE.Group | null>(null)
  useEffect(() => {
    if (!modelId) return
    let live = true
    let job = loaded.get(modelId)
    if (!job) {
      job = files.get(modelId).then((blob) => (blob ? loadModel(blob) : null)).catch(() => null)
      loaded.set(modelId, job)
    }
    void job.then((group) => {
      if (!live) return
      setModel(group)
      invalidate()
    })
    return () => {
      live = false
    }
  }, [files, modelId, invalidate])
  return modelId ? model : null
}

interface Props extends Omit<ComponentProps<'group'>, 'children'> {
  item: PlacedItem
  catalog: Catalog
  selected?: boolean
}

/** One placed object, standing on the floor of its level. */
export function ItemModel({ item, catalog, selected = false, ...props }: Props) {
  const asset = catalog.assets.find((a) => a.id === item.assetId)
  const finish = finishFor(item, catalog)
  const model = useModel(asset?.modelId ?? null)
  const { w, d, h, cabinet } = item
  const group = useMemo(() => {
    if (cabinet) return buildCabinetModel(cabinet, finish)
    if (model) return fitModel(model, { w, d, h })
    return buildAsset(asset ? { shape: asset.shape, color: asset.color, w, d, h } : { shape: 'model', color: '#9ca3af', w, d, h }, finish)
  }, [cabinet, finish, model, asset, w, d, h])
  useEffect(() => () => {
    if (!model) disposeGroup(group)
  }, [group, model])
  const outline = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w / 1000 + 0.03, h / 1000 + 0.03, d / 1000 + 0.03)), [w, d, h])
  useEffect(() => () => outline.dispose(), [outline])
  return (
    <group position={[item.x / 1000, item.elevation / 1000, item.y / 1000]} rotation-y={(-item.rotation * Math.PI) / 180} {...props}>
      <primitive object={group} />
      {selected && (
        <lineSegments geometry={outline} position-y={h / 2000} userData={{ helper: true }}>
          <lineBasicMaterial color="#d10f10" />
        </lineSegments>
      )}
    </group>
  )
}
