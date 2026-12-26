import { useEffect, useMemo, useState } from 'react'
import type * as THREE from 'three'
import { useServices } from '../hooks/useServices'
import { cabinetProblem, type CabinetSpec } from '@/domain/cabinet'
import type { Asset, Material } from '@/domain/catalog'
import { buildAsset, buildCabinetModel } from './furniture'
import { fitModel, loadModel } from './models'
import { surface } from './surfaces'
import { thumbnail } from './thumbnails'

/** Draws after paint, one per task, so a long list stays responsive. A broken file leaves the tile empty. */
function Picture({ pictureKey, build, className }: { pictureKey: string; build: () => Promise<THREE.Group>; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    const draw = async () => {
      const next = await thumbnail(pictureKey, build)
      if (live) setUrl(next)
    }
    const timer = setTimeout(() => void draw().catch(() => undefined))
    return () => {
      live = false
      clearTimeout(timer)
    }
    // `pictureKey` covers every field the picture depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pictureKey])
  return url ? <img src={url} alt="" draggable={false} className={className} /> : <span className={className} />
}

export function AssetPicture({ asset, className }: { asset: Asset; className?: string }) {
  const { files } = useServices()
  return <Picture className={className} pictureKey={[asset.shape, asset.modelId, asset.w, asset.d, asset.h, asset.color].join('|')} build={async () => {
    const blob = asset.modelId ? await files.get(asset.modelId) : null
    return blob ? fitModel(await loadModel(blob), asset) : buildAsset(asset)
  }} />
}

export function CabinetPicture({ spec, finish, className }: { spec: CabinetSpec; finish: Material | undefined; className?: string }) {
  // A half-typed size keeps the tile empty until the workshop can build it.
  return <Picture className={className} pictureKey={JSON.stringify([spec, finish?.color, finish?.texture])} build={async () => {
    const problem = cabinetProblem(spec)
    if (problem) throw new Error(problem)
    return buildCabinetModel(spec, finish)
  }} />
}

/** A flat swatch of the same texture the 3D view uses. */
export function MaterialSwatch({ material, className }: { material: Material; className?: string }) {
  const image = surface(material).map?.image as HTMLCanvasElement | undefined
  const url = useMemo(() => image?.toDataURL('image/webp', 0.8), [image])
  return <span aria-hidden className={className} style={{ backgroundColor: material.color, backgroundImage: url && `url(${url})`, backgroundSize: 'cover' }} />
}
