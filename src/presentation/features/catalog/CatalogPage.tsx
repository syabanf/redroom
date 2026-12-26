import { useState } from 'react'
import { Plus, Search, Sofa, Sparkles } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { newId } from '@/lib/id'
import { percent, rupiah, plural } from '@/lib/format'
import { CABINET_DEFAULT, CABINET_LABEL, type CabinetTemplate, type CabinetType } from '@/domain/cabinet'
import { CATEGORY_LABEL, MATERIAL_LABEL, searchAssets, type Asset, type AssetCategory, type Material, type MaterialKind, type Texture } from '@/domain/catalog'
import { blankPaint, isPaint } from '@/domain/master'
import { useAction } from '../../hooks/useAction'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { AssetPicture, MaterialSwatch } from '../../three/AssetPicture'
import { loadModel, sizeOf } from '../../three/models'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Dialog } from '../../ui/Dialog'
import { Input, Select } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { ColorField, Labeled, MoneyField, NumberField } from '../../ui/Labeled'
import { PageHeader } from '../../ui/PageHeader'
import { RemoveButton } from '../../ui/RemoveButton'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { FurnitureGenerator } from '../generator/FurnitureGenerator'
import { NameInput } from '../master/NameInput'
import { TemplateForm, TemplateGrid, WorkshopForm } from './CustomFurniture'

const CATEGORIES = Object.keys(CATEGORY_LABEL) as AssetCategory[]
const KINDS = Object.keys(MATERIAL_LABEL) as MaterialKind[]
const VIEWS = [{ value: 'assets', label: 'Furniture' }, { value: 'custom', label: 'Custom furniture' }, { value: 'paints', label: 'Paint colors' }, { value: 'materials', label: 'Materials' }] as const
const TEXTURE_LABEL: Record<Texture, string> = { plain: 'Plain color', wood: 'Wood planks', herringbone: 'Herringbone', tile: 'Tiles', marble: 'Marble', carpet: 'Carpet', slats: 'Wood slats', fabric: 'Fabric' }
const blankMaterial = (): Material => ({ ...blankPaint(newId('mat')), kind: 'floor', texture: 'wood', color: '#c8a477' })
const blankTemplate = (): CabinetTemplate => ({ id: newId('tpl'), name: '', spec: CABINET_DEFAULT.base })
const blankAsset = (): Asset => ({ id: newId('asset'), sku: '', name: '', category: 'decor', shape: 'model', w: 600, d: 600, h: 600, elevation: 0, color: '#c9b79f', price: 0, installCost: 0, supplier: '', leadDays: 7, modelId: null })

function AssetForm({ asset, isNew, onClose, onSaved }: { asset: Asset; isNew: boolean; onClose: () => void; onSaved: () => void }) {
  const { catalog, files } = useServices()
  const act = useAction()
  const [draft, setDraft] = useState(asset)
  const set = (patch: Partial<Asset>) => setDraft((d) => ({ ...d, ...patch }))
  const custom = draft.shape === 'model'
  return (
    <Dialog variant="side" title={isNew ? 'New item' : draft.name} onClose={onClose}>
      <div className="space-y-4 overflow-y-auto p-1">
        <AssetPicture asset={draft} className="mx-auto block size-40 rounded-2xl bg-raised" />
        {custom && (
          <Labeled label="3D model (GLB)" hint={draft.modelId ? 'Model attached. Choose another file to replace it.' : 'Without a model, the item shows as a box of its size.'}>
            <input type="file" accept=".glb" className="block w-full text-sm file:mr-3 file:h-10 file:cursor-pointer file:rounded-lg file:border-0 file:bg-raised file:px-4 file:font-semibold file:text-fg" onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              const result = await act(async () => ({ size: sizeOf(await loadModel(file)), id: await files.put(file) }), 'Model loaded')
              if (result) set({ modelId: result.value.id, ...result.value.size })
            }} />
          </Labeled>
        )}
        <Labeled label="Item name"><Input value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Labeled>
        <div className="grid grid-cols-2 gap-3">
          <Labeled label="SKU"><Input value={draft.sku} onChange={(e) => set({ sku: e.target.value })} /></Labeled>
          <Labeled label="Category"><Select className="w-full" value={draft.category} onChange={(e) => set({ category: e.target.value as AssetCategory })} options={CATEGORIES.map((value) => ({ value, label: CATEGORY_LABEL[value] }))} /></Labeled>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="Width" unit="mm" min={1} max={10_000} value={draft.w} onCommit={(w) => set({ w })} />
          <NumberField label="Depth" unit="mm" min={1} max={10_000} value={draft.d} onCommit={(d) => set({ d })} />
          <NumberField label="Height" unit="mm" min={1} max={6000} value={draft.h} onCommit={(h) => set({ h })} />
        </div>
        <MoneyField label="Purchase price" value={draft.price} onChange={(price) => set({ price })} />
        <MoneyField label="Installation cost" value={draft.installCost} onChange={(installCost) => set({ installCost })} />
        <div className="grid grid-cols-2 gap-3">
          <NameInput kind="suppliers" value={draft.supplier} onChange={(supplier) => set({ supplier })} />
          <NumberField label="Lead time" unit="days" min={0} max={365} value={draft.leadDays} onCommit={(leadDays) => set({ leadDays })} />
        </div>
        {!draft.modelId && <ColorField color={draft.color} onChange={(color) => set({ color })} />}
        <p className="text-xs text-muted">New prices apply at once to every design that is not locked in a revision.</p>
        <Button variant="accent" singleFlight className="w-full" onClick={async () => {
          if (await act(() => catalog.saveAsset(draft), `${draft.name} saved`)) onSaved()
        }}>Save item</Button>
        {!isNew && <RemoveButton label="Delete from catalog" warning={`${asset.name} will leave the catalog.`} onRemove={async () => {
          if (await act(() => catalog.removeAsset(asset.id), `${asset.name} deleted`)) onSaved()
        }} />}
      </div>
    </Dialog>
  )
}

function MaterialForm({ material, isNew, onClose, onSaved }: { material: Material; isNew: boolean; onClose: () => void; onSaved: () => void }) {
  const { catalog } = useServices()
  const act = useAction()
  const [draft, setDraft] = useState(material)
  const set = (patch: Partial<Material>) => setDraft((d) => ({ ...d, ...patch }))
  return (
    <Dialog variant="side" title={!isNew ? material.name : isPaint(material) ? 'New paint color' : 'New material'} description={isPaint(material) ? 'Wall paint' : MATERIAL_LABEL[material.kind]} onClose={onClose}>
      <div className="space-y-4 overflow-y-auto p-1">
        <Labeled label="Material name"><Input value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Labeled>
        {!isPaint(material) && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {isNew && <Labeled label="Used on"><Select className="w-full" value={draft.kind} onChange={(e) => set({ kind: e.target.value as MaterialKind, ...(e.target.value === 'wall' && draft.texture === 'plain' && { texture: 'tile' as const }) })} options={KINDS.map((value) => ({ value, label: MATERIAL_LABEL[value] }))} /></Labeled>}
              {/* A plain wall is a paint, and paints have their own list. */}
              <Labeled label="Pattern"><Select className="w-full" value={draft.texture} onChange={(e) => set({ texture: e.target.value as Texture })} options={(Object.keys(TEXTURE_LABEL) as Texture[]).filter((t) => draft.kind !== 'wall' || t !== 'plain').map((value) => ({ value, label: TEXTURE_LABEL[value] }))} /></Labeled>
            </div>
            <NumberField label="Pattern repeats every" unit="mm" min={10} max={10_000} value={draft.repeatMm} onCommit={(repeatMm) => set({ repeatMm })} />
          </>
        )}
        <ColorField color={draft.color} onChange={(color) => set({ color })} />
        {isPaint(draft) && <Labeled label="Factory color code"><Input value={draft.sku} placeholder="BL-204" onChange={(e) => set({ sku: e.target.value })} /></Labeled>}
        <MoneyField label="Price per m²" value={draft.pricePerM2} onChange={(pricePerM2) => set({ pricePerM2 })} />
        {draft.kind === 'finish'
          ? <NumberField label="Furniture surcharge" unit="%" min={0} max={200} value={draft.upcharge * 100} onCommit={(v) => set({ upcharge: v / 100 })} />
          : (
            <>
              <MoneyField label="Installation labor per m²" value={draft.laborPerM2} onChange={(laborPerM2) => set({ laborPerM2 })} />
              <NumberField label="Waste" unit="%" min={0} max={50} value={draft.waste * 100} onCommit={(v) => set({ waste: v / 100 })} />
            </>
          )}
        <div className="grid grid-cols-2 gap-3">
          <NameInput kind="suppliers" value={draft.supplier} onChange={(supplier) => set({ supplier })} />
          <NumberField label="Lead time" unit="days" min={0} max={365} value={draft.leadDays} onCommit={(leadDays) => set({ leadDays })} />
        </div>
        <Button variant="accent" singleFlight className="w-full" onClick={async () => {
          if (await act(() => catalog.saveMaterial(draft), `${draft.name} saved`)) onSaved()
        }}>Save {isPaint(draft) ? 'color' : 'material'}</Button>
        {!isNew && <RemoveButton label={isPaint(material) ? 'Delete color' : 'Delete material'} warning={`${material.name} will leave the catalog.`} onRemove={async () => {
          if (await act(() => catalog.removeMaterial(material.id), `${material.name} deleted`)) onSaved()
        }} />}
      </div>
    </Dialog>
  )
}

export function CatalogPage() {
  const { catalog } = useServices()
  const { data, error, reload } = useResource('catalog', catalog.get)
  const [params, setParams] = useSearchParams()
  const [asset, setAsset] = useState<{ value: Asset; isNew: boolean } | null>(null)
  const [material, setMaterial] = useState<{ value: Material; isNew: boolean } | null>(null)
  const [template, setTemplate] = useState<{ value: CabinetTemplate; isNew: boolean } | null>(null)
  const [pricing, setPricing] = useState(false)
  const [generating, setGenerating] = useState(false)
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <CardSkeleton lines={8} />
  const view = VIEWS.find((v) => v.value === params.get('view'))?.value ?? 'assets'
  const query = params.get('q') ?? ''
  const filter = params.get('kind') ?? 'all'
  const set = (key: string, value: string) => setParams((p) => {
    if (value) p.set(key, value)
    else p.delete(key)
    return p
  }, { replace: true })
  const clear = <Button size="sm" onClick={() => setParams(view === 'assets' ? {} : { view }, { replace: true })}>Clear filters</Button>
  const saved = () => {
    setAsset(null)
    setMaterial(null)
    setTemplate(null)
    setPricing(false)
    void reload()
  }
  const allAssets = searchAssets(data.assets, query, 'all')
  const assets = searchAssets(data.assets, query, filter as AssetCategory | 'all')
  const has = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase())
  const allMaterials = data.materials.filter((m) => isPaint(m) === (view === 'paints') && has(`${m.name} ${m.sku} ${m.supplier} ${m.color}`))
  const templates = data.cabinets.filter((t) => has(`${t.name} ${CABINET_LABEL[t.spec.type]}`))
  const shownTemplates = templates.filter((t) => filter === 'all' || t.spec.type === filter)
  const materials = allMaterials.filter((m) => filter === 'all' || m.kind === filter)
  const chips = view === 'custom'
    ? [{ value: 'all', label: 'All', count: templates.length }, ...(Object.keys(CABINET_LABEL) as CabinetType[]).map((t) => ({ value: t, label: CABINET_LABEL[t], count: templates.filter((c) => c.spec.type === t).length }))]
    : view === 'assets'
    ? [{ value: 'all', label: 'All', count: allAssets.length }, ...CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c], count: allAssets.filter((a) => a.category === c).length }))]
    : [{ value: 'all', label: 'All', count: allMaterials.length }, ...KINDS.map((k) => ({ value: k, label: MATERIAL_LABEL[k], count: allMaterials.filter((m) => m.kind === k).length }))]

  return (
    <>
      <PageHeader icon={<Sofa className="size-6" />} kicker={`${plural(data.assets.length, 'item')}, ${data.cabinets.length} custom, ${plural(data.materials.length, 'material')}`} title="Catalog" actions={
        <>
          {view === 'custom' && <Button variant="card" onClick={() => setPricing(true)}>Workshop prices</Button>}
          {view === 'custom' && <Button variant="accent" onClick={() => setGenerating(true)}><Sparkles aria-hidden className="size-4" />Create from a style</Button>}
          {view === 'assets' && <Button variant="ink" onClick={() => setAsset({ value: blankAsset(), isNew: true })}><Plus aria-hidden className="size-4" />Add item</Button>}
          {view === 'custom' && <Button variant="ink" onClick={() => setTemplate({ value: blankTemplate(), isNew: true })}><Plus aria-hidden className="size-4" />Custom furniture</Button>}
          {view === 'paints' && <Button variant="ink" onClick={() => setMaterial({ value: blankPaint(newId('paint')), isNew: true })}><Plus aria-hidden className="size-4" />Add color</Button>}
          {view === 'materials' && <Button variant="ink" onClick={() => setMaterial({ value: blankMaterial(), isNew: true })}><Plus aria-hidden className="size-4" />Add material</Button>}
        </>
      } />
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Tabs label="Catalog type" value={view} className="no-scrollbar max-w-full shrink overflow-x-auto" onChange={(v) => setParams(v === 'assets' ? {} : { view: v }, { replace: true })} options={VIEWS} />
          <Input className="w-full sm:ml-auto sm:w-72" aria-label="Search catalog" placeholder="Search name or supplier" icon={<Search aria-hidden className="size-4" />} value={query} onChange={(e) => set('q', e.target.value)} />
        </div>
        {view !== 'paints' && <FilterChips label="Category" options={chips} value={filter} onChange={(v) => set('kind', v === 'all' ? '' : v)} />}
        {view === 'custom' ? (
          shownTemplates.length === 0 ? <div className="mt-4"><EmptyState title="No matching custom furniture" action={clear} /></div> : <TemplateGrid templates={shownTemplates} catalog={data} onOpen={(value) => setTemplate({ value, isNew: false })} />
        ) : view === 'assets' ? (
          assets.length === 0 ? <div className="mt-4"><EmptyState title="No matching items" action={clear} /></div> : (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
              {assets.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => setAsset({ value: a, isNew: false })} className="h-full w-full cursor-pointer rounded-2xl bg-raised p-3 text-left transition-colors hover:bg-control">
                    <AssetPicture asset={a} className="mx-auto block aspect-square w-full max-w-40" />
                    <span className="mt-2 block text-sm font-semibold">{a.name}</span>
                    <span className="block text-xs text-muted tabular">{a.w} × {a.d} × {a.h} mm</span>
                    <span className="mt-1 block text-sm font-semibold tabular">{rupiah(a.price)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : materials.length === 0 ? <div className="mt-4"><EmptyState title={`No matching ${view === 'paints' ? 'paint colors' : 'materials'}`} action={clear} /></div> : (
          <ul className="mt-2 divide-y divide-line">
            {materials.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => setMaterial({ value: m, isNew: false })} className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-4 rounded-xl px-2 py-3 text-left hover:bg-raised">
                  <MaterialSwatch key={m.color} material={m} className="size-12 shrink-0 rounded-xl ring-1 ring-black/10" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{m.name}</span><span className="block truncate text-xs text-muted">{isPaint(m) ? m.color.toUpperCase() : MATERIAL_LABEL[m.kind]}, {m.supplier || 'no supplier yet'}, {plural(m.leadDays, 'day')}</span></span>
                  <span className="shrink-0 text-right text-sm"><span className="block font-semibold tabular">{rupiah(m.pricePerM2)}/m²</span><span className="block text-xs text-muted tabular">{m.kind === 'finish' ? `furniture +${percent(m.upcharge)}` : `labor ${rupiah(m.laborPerM2)}`}</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {asset && <AssetForm key={asset.value.id} asset={asset.value} isNew={asset.isNew} onClose={() => setAsset(null)} onSaved={saved} />}
      {template && <TemplateForm key={template.value.id} template={template.value} isNew={template.isNew} catalog={data} onClose={() => setTemplate(null)} onSaved={saved} />}
      {generating && <FurnitureGenerator catalog={data} pickLabel="Adjust and save" onClose={() => setGenerating(false)} onPick={(value) => {
        setGenerating(false)
        setTemplate({ value, isNew: true })
      }} />}
      {pricing && <WorkshopForm workshop={data.workshop} onClose={() => setPricing(false)} onSaved={saved} />}
      {material && <MaterialForm key={material.value.id} material={material.value} isNew={material.isNew} onClose={() => setMaterial(null)} onSaved={saved} />}
    </>
  )
}
