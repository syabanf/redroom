import { useState } from 'react'
import { Copy, RotateCw, Trash2, TriangleAlert, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { newId } from '@/lib/id'
import { meters, number, rupiah, signedRupiah, squareMeters, plural } from '@/lib/format'
import type { CabinetSpec } from '@/domain/cabinet'
import { cabinetProblem } from '@/domain/cabinet'
import type { Material, MaterialKind } from '@/domain/catalog'
import { clampOpening, OPENING_LABEL, wallLength, withWalls, type Opening, type PlacedItem, type RoomSettings, type Wall, type WallKind } from '@/domain/design'
import { finishFor, itemCost, sellingFactor } from '@/domain/estimate'
import { add, scale, unit } from '@/domain/geometry'
import { mepOf } from '@/domain/mep'
import { blankPaint, isPaint } from '@/domain/master'
import { roomQuantities, type Room } from '@/domain/rooms'
import { wallThrough } from '@/domain/snap'
import { useIsOwner } from '../../hooks/useAccount'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { blocksOf, measurementsOf } from '@/domain/blocks'
import { AssetPicture, MaterialSwatch } from '../../three/AssetPicture'
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Field'
import { ColorField, Labeled, NumberField } from '../../ui/Labeled'
import { Tabs } from '../../ui/Tabs'
import { BlockInspector, MeasurementInspector } from './BlockInspector'
import { CabinetForm } from './CabinetForm'
import { FixtureInspector, RunInspector } from './MepInspector'
import { SaveTemplate } from './SaveTemplate'
import { useStudio } from './useStudio'

export function Facts({ rows }: { rows: readonly (readonly [string, string])[] }) {
  return (
    <dl className="space-y-1.5 rounded-2xl bg-raised p-3 text-sm">
      {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="shrink-0 text-muted">{k}</dt><dd className="text-right font-medium tabular">{v}</dd></div>)}
    </dl>
  )
}

/** Name field that saves once, when the user leaves it or presses Enter. */
export function NameField({ label, value, onCommit }: { label: string; value: string; onCommit: (value: string) => void }) {
  const [text, setText] = useState(value)
  const save = () => {
    const next = text.trim()
    if (!next) setText(value)
    else if (next !== value) onCommit(next)
  }
  return <Labeled label={label}><Input value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && save()} /></Labeled>
}

export function MaterialList({ options, value, onPick, describe }: { options: readonly Material[]; value: string | null; onPick: (id: string | null) => void; describe: (m: Material) => string }) {
  return (
    <ul className="space-y-1">
      {[null, ...options].map((m) => (
        <li key={m?.id ?? 'none'}>
          <button type="button" aria-pressed={value === (m?.id ?? null)} onClick={() => onPick(m?.id ?? null)} className={cn('flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left', value === (m?.id ?? null) ? 'bg-invert text-on-invert' : 'hover:bg-raised')}>
            {m ? <MaterialSwatch key={m.color + m.texture} material={m} className="size-10 shrink-0 rounded-lg ring-1 ring-black/10" /> : <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-dashed border-line-strong"><X aria-hidden className="size-4" /></span>}
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{m?.name ?? 'No material'}</span>
              <span className="block truncate text-xs opacity-70 tabular">{m ? describe(m) : 'Not in the estimate'}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

const FIELD = { floor: 'floorId', wall: 'wallId', ceiling: 'ceilingId' } as const
type Surface = keyof typeof FIELD & MaterialKind

/** Any colour becomes a paint in the catalog, priced like the newest one, and goes straight onto the wall. */
function PaintMixer({ onApply }: { onApply: (id: string) => void }) {
  const { catalog, updateCatalog } = useStudio()
  const services = useServices()
  const act = useAction()
  const [draft, setDraft] = useState<{ name: string; color: string } | null>(null)
  if (!draft) return <Button size="sm" className="w-full" onClick={() => setDraft({ name: '', color: '#a9c4d6' })}>Make your own paint color</Button>
  return (
    <div className="space-y-3 rounded-2xl bg-raised p-3">
      <ColorField color={draft.color} onChange={(color) => setDraft({ ...draft, color })} />
      <Labeled label="Color name"><Input value={draft.name} placeholder={`Paint ${draft.color.toUpperCase()}`} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Labeled>
      <div className="flex gap-2">
        <Button size="sm" variant="ink" singleFlight onClick={async () => {
          const name = draft.name.trim() || `Paint ${draft.color.toUpperCase()}`
          const paint = { ...(catalog.materials.find(isPaint) ?? blankPaint('')), id: newId('paint'), sku: '', name, color: draft.color }
          if (!(await act(() => updateCatalog(() => services.catalog.saveMaterial(paint)), `${name} applied to the walls`))) return
          setDraft(null)
          onApply(paint.id)
        }}>Apply color</Button>
        <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
      </div>
    </div>
  )
}

function RoomInspector({ room }: { room: Room }) {
  const { floor, analysis, catalog, commit } = useStudio()
  const [surface, setSurface] = useState<Surface>('floor')
  const q = roomQuantities(room, analysis, floor)
  const area = { floor: q.floorM2, wall: q.wallM2, ceiling: q.ceilingM2 }[surface]
  const current = catalog.materials.find((m) => m.id === room.settings[FIELD[surface]])
  const patch = (label: string, change: Partial<RoomSettings>) => commit(label, (f) => ({ ...f, rooms: f.rooms.map((r) => (r.id === room.settings.id ? { ...r, ...change } : r)) }))
  return (
    <>
      <NameField key={room.settings.name} label="Room name" value={room.settings.name} onCommit={(name) => patch('Room name changed', { name })} />
      <Facts rows={[['Floor area', squareMeters(q.floorM2)], ['Net wall area', squareMeters(q.wallM2)], ['Perimeter', meters(room.perimeterMm)], ['Volume', `${number(q.volumeM3)} m³`]]} />
      <Tabs label="Surface" value={surface} onChange={setSurface} options={[{ value: 'floor', label: 'Floor' }, { value: 'wall', label: 'Wall' }, { value: 'ceiling', label: 'Ceiling' }]} />
      {surface === 'wall' && <PaintMixer onApply={(wallId) => patch('Paint color changed', { wallId })} />}
      {current && analysis.rooms.length > 1 && (
        <Button size="sm" className="w-full" onClick={() => commit(`${current.name} applied in every room`, (f) => ({ ...f, rooms: f.rooms.map((r) => ({ ...r, [FIELD[surface]]: current.id })) }))}>Use {current.name} in every room</Button>
      )}
      <MaterialList
        options={catalog.materials.filter((m) => m.kind === surface)}
        value={room.settings[FIELD[surface]]}
        onPick={(id) => patch('Room material changed', { [FIELD[surface]]: id })}
        describe={(m) => `${rupiah((m.pricePerM2 + m.laborPerM2) * area * (1 + m.waste))} for ${squareMeters(area)}`}
      />
    </>
  )
}

function KindTabs({ value, onChange }: { value: WallKind; onChange: (kind: WallKind) => void }) {
  return (
    <div>
      <Tabs label="Building status" value={value} onChange={onChange} options={[{ value: 'existing', label: 'Existing' }, { value: 'new', label: 'Newly built' }]} />
      <p className="mt-1.5 text-xs text-muted">{value === 'new' ? 'Counted in the estimate as civil works.' : 'Adds no cost.'}</p>
    </div>
  )
}

function WallInspector({ wall }: { wall: Wall }) {
  const { commit, removeSelection } = useStudio()
  const patch = (label: string, change: Partial<Wall>) => commit(label, (f) => withWalls(f, f.walls.map((w) => (w.id === wall.id ? { ...w, ...change } : w))))
  return (
    <>
      <KindTabs value={wall.kind} onChange={(kind) => patch('Wall status changed', { kind })} />
      <div className="grid grid-cols-2 gap-2">
        <NumberField compact label="Length" unit="mm" min={100} max={60_000} step={50} value={wallLength(wall)} onCommit={(length) => commit('Wall length changed', (f) => {
          const b = add(wall.a, scale(unit(wall.a, wall.b), length))
          const same = (p: typeof wall.b) => Math.hypot(p.x - wall.b.x, p.y - wall.b.y) < 1
          return withWalls(f, f.walls.map((w) => ({ ...w, a: same(w.a) ? b : w.a, b: same(w.b) ? b : w.b })))
        })} />
        <NumberField compact label="Thickness" unit="mm" min={50} max={500} step={10} value={wall.thickness} onCommit={(thickness) => patch('Wall thickness changed', { thickness })} />
      </div>
      <Button variant="danger" onClick={removeSelection}><Trash2 aria-hidden className="size-4" />Delete wall</Button>
    </>
  )
}

function OpeningInspector({ opening, wall }: { opening: Opening; wall: Wall }) {
  const { floor, commit, removeSelection } = useStudio()
  const patch = (label: string, change: Partial<Opening>) => commit(label, (f) => ({ ...f, openings: f.openings.map((o) => (o.id === opening.id ? clampOpening({ ...o, ...change }, wall) : o)) }))
  return (
    <>
      <Tabs label="Opening type" value={opening.type} onChange={(type) => patch('Opening type changed', { type, sill: type === 'door' ? 0 : 900, height: type === 'door' ? 2100 : 1200 })} options={[{ value: 'door', label: 'Door' }, { value: 'window', label: 'Window' }]} />
      <KindTabs value={opening.kind} onChange={(kind) => patch('Opening status changed', { kind })} />
      <div className="grid grid-cols-2 gap-2">
        <NumberField compact label="Width" unit="mm" min={300} max={6000} step={50} value={opening.width} onCommit={(width) => patch('Opening width changed', { width })} />
        <NumberField compact label="Height" unit="mm" min={300} max={floor.height - opening.sill} step={50} value={opening.height} onCommit={(height) => patch('Opening height changed', { height })} />
        <NumberField compact label="Above floor" unit="mm" min={0} max={floor.height - opening.height} step={50} value={opening.sill} onCommit={(sill) => patch('Opening position changed', { sill })} />
        <NumberField compact label="From wall end" unit="mm" step={50} value={opening.at - opening.width / 2} onCommit={(from) => patch('Opening position changed', { at: from + opening.width / 2 })} />
      </div>
      {opening.type === 'door' && opening.width >= 1300 && <p className="text-xs text-muted">Openings 1,300 mm or wider are drawn without a door leaf.</p>}
      <Button variant="danger" onClick={removeSelection}><Trash2 aria-hidden className="size-4" />Delete {OPENING_LABEL[opening.type].toLowerCase()}</Button>
    </>
  )
}

function ItemInspector({ item }: { item: PlacedItem }) {
  const owner = useIsOwner()
  const { floor, catalog, project, commit, editItem, removeSelection, select } = useStudio()
  const [tab, setTab] = useState<'place' | 'look' | 'swap'>('place')
  const [invalid, setInvalid] = useState<CabinetSpec | null>(null)
  const asset = catalog.assets.find((a) => a.id === item.assetId)
  const cost = itemCost(item, catalog)
  const total = cost.material + cost.labor
  const clash = item.elevation < floor.height && wallThrough(floor, item)
  const set = (label: string, patch: Partial<PlacedItem>) => {
    editItem(item.id, label, patch)
  }
  const finish = finishFor(item, catalog)
  const others = asset ? catalog.assets.filter((a) => a.category === asset.category && a.id !== asset.id) : []
  const priceOf = (assetId: string) => {
    const c = itemCost({ ...item, assetId }, catalog)
    return c.material + c.labor
  }
  return (
    <>
      <div className="flex items-center gap-3">
        {asset && <AssetPicture asset={asset} className="block size-16 shrink-0 rounded-xl bg-raised" />}
        <div className="min-w-0">
          <p className="font-semibold">{item.name}</p>
          <p className="text-xs text-muted">{asset ? `${asset.sku}, ${asset.supplier}` : 'Made in the workshop'}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => set('Object rotated', { rotation: (item.rotation + 90) % 360 })} title="R key"><RotateCw aria-hidden className="size-3.5" />Rotate</Button>
        <Button size="sm" onClick={() => {
          const copy = { ...item, id: newId('item'), x: item.x + 300, y: item.y + 300 }
          commit(`${item.name} duplicated`, (f) => ({ ...f, items: [...f.items, copy] }))
          select({ type: 'item', id: copy.id })
        }}><Copy aria-hidden className="size-3.5" />Duplicate</Button>
        <Button size="sm" variant="danger" onClick={removeSelection} title="Delete key"><Trash2 aria-hidden className="size-3.5" />Delete</Button>
      </div>
      {clash && <p role="alert" className="flex gap-2 rounded-xl bg-warning-soft p-3 text-sm text-warning"><TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />This object runs through a wall. Move it until it is clear.</p>}
      <Facts rows={[
        ...(owner ? [['Cost', rupiah(total)] as const] : []),
        ['Client price', rupiah(Math.round((total * sellingFactor(project.rates)) / 1000) * 1000)],
        ...(asset ? [['Supplier', asset.supplier] as const, ['Lead time', plural(asset.leadDays, 'day')] as const] : [['Production time', '21 days'] as const]),
      ]} />
      <Tabs label="Object settings" value={tab} onChange={setTab} options={[
        { value: 'place', label: 'Position' },
        { value: 'look', label: item.cabinet ? 'Construction' : 'Finish' },
        ...(asset ? [{ value: 'swap' as const, label: 'Replace' }] : []),
      ]} />
      {tab === 'place' && (
        <div className="grid grid-cols-2 gap-2">
          <NumberField compact label="X position" unit="mm" step={10} value={item.x} onCommit={(x) => set('Object moved', { x })} />
          <NumberField compact label="Y position" unit="mm" step={10} value={item.y} onCommit={(y) => set('Object moved', { y })} />
          <NumberField compact label="Above floor" unit="mm" min={0} max={floor.height} step={50} value={item.elevation} onCommit={(elevation) => set('Elevation changed', { elevation })} />
          <NumberField compact label="Rotation" unit="°" min={-360} max={360} step={15} value={item.rotation} onCommit={(r) => set('Object rotated', { rotation: (r + 360) % 360 })} />
          {!item.cabinet && <p className="col-span-2 text-xs text-muted tabular">Product size {item.w} × {item.d} × {item.h} mm</p>}
        </div>
      )}
      {tab === 'look' && item.cabinet && (
        <CabinetForm spec={invalid ?? item.cabinet} catalog={catalog} onChange={(spec) => {
          // A half-finished edit, such as a wider body before its extra door, stays in the form until it can be built.
          if (cabinetProblem(spec)) return setInvalid(spec)
          setInvalid(null)
          set('Cabinet construction changed', { cabinet: spec, w: spec.width, d: spec.depth, h: spec.height })
        }} action={(problem) => <SaveTemplate name={item.name} spec={item.cabinet!} disabled={problem} />} />
      )}
      {tab === 'look' && asset && (
        asset.modelId ? <p className="text-sm text-muted">GLB models use the materials in their own file.</p> : (
          <MaterialList options={catalog.materials.filter((m) => m.kind === 'finish')} value={finish?.id ?? null} onPick={(finishId) => set('Finish changed', { finishId })} describe={(m) => (m.upcharge ? `${signedRupiah(Math.round(asset.price * m.upcharge))} on the standard price` : 'No extra cost')} />
        )
      )}
      {tab === 'swap' && asset && (
        <ul className="space-y-1">
          {others.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => set(`${asset.name} replaced with ${o.name}`, { assetId: o.id, name: o.name, w: o.w, d: o.d, h: o.h, elevation: o.elevation })} className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left hover:bg-raised">
                <AssetPicture asset={o} className="block size-12 shrink-0 rounded-lg bg-raised" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{o.name}</span>
                  <span className={cn('block text-xs font-semibold tabular', priceOf(o.id) > total ? 'text-danger' : 'text-success')}>{signedRupiah(priceOf(o.id) - total)}</span>
                </span>
              </button>
            </li>
          ))}
          {others.length === 0 && <li className="text-sm text-muted">No other items in this category yet.</li>}
        </ul>
      )}
    </>
  )
}

/** Settings of whatever is selected. Renders nothing without a selection. */
export function Inspector() {
  const { floor, analysis, selection, select } = useStudio()
  if (!selection) return null
  const { type, id } = selection
  const room = type === 'room' && analysis.rooms.find((r) => r.settings.id === id)
  const wall = type === 'wall' && floor.walls.find((w) => w.id === id)
  const opening = type === 'opening' && floor.openings.find((o) => o.id === id)
  const host = opening && floor.walls.find((w) => w.id === opening.wallId)
  const item = type === 'item' && floor.items.find((i) => i.id === id)
  const fixture = type === 'fixture' && mepOf(floor).points.find((p) => p.id === id)
  const run = type === 'run' && mepOf(floor).runs.find((r) => r.id === id)
  const block = type === 'block' && blocksOf(floor).find((b) => b.id === id)
  const measurement = type === 'measurement' && measurementsOf(floor).some((m) => m.id === id)
  const title = block ? 'Shape' : measurement ? 'Dimension' : fixture ? 'MEP point' : run ? 'MEP line' : room ? 'Room' : wall ? 'Wall' : opening ? OPENING_LABEL[opening.type] : item ? (item.cabinet ? 'Custom cabinet' : 'Furniture') : null
  // Undo can remove the selected object.
  if (!title) return null
  return (
    <aside aria-label={`${title} settings`} className="flex min-h-0 w-full flex-col gap-4 md:w-72 lg:w-80">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-semibold">{title}</h2>
        <Button size="icon-sm" variant="ghost" aria-label="Close settings" onClick={() => select(null)}><X aria-hidden className="size-4" /></Button>
      </div>
      <div key={id} className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto p-1">
        {room && <RoomInspector room={room} />}
        {wall && <WallInspector wall={wall} />}
        {opening && host && <OpeningInspector opening={opening} wall={host} />}
        {item && <ItemInspector item={item} />}
        {fixture && <FixtureInspector point={fixture} />}
        {block && <BlockInspector block={block} />}
        {measurement && <MeasurementInspector id={id} />}
        {run && <RunInspector run={run} />}
      </div>
    </aside>
  )
}
