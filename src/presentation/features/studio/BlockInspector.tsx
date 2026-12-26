import { useState } from 'react'
import { Copy, FlipHorizontal2, Group, RotateCw, Trash2, Ungroup } from 'lucide-react'
import { meters, number, rupiah, squareMeters } from '@/lib/format'
import { BLOCK_UNIT, blockQuantities, blocksOf, blockSize, editBlocks, gap3, groupBlocks, measurementsOf, mirrorBlocks, moveParts, resizeBlocks, turnParts, type Block, type BlockUnit } from '@/domain/blocks'
import { Button } from '../../ui/Button'
import { ColorField, MoneyField, NumberField } from '../../ui/Labeled'
import { Tabs } from '../../ui/Tabs'
import { Facts, MaterialList, NameField } from './Inspector'
import { useStudio } from './useStudio'

const UNITS = Object.entries(BLOCK_UNIT).map(([value, label]) => ({ value: value as BlockUnit, label: `Per ${label}` }))

/** Commits on leaving the field, because a step per digit would fill the undo list. */
function PriceField({ price, onCommit }: { price: number; onCommit: (price: number) => void }) {
  const [draft, setDraft] = useState(price)
  return <div onBlur={() => draft !== price && onCommit(draft)} onKeyDown={(e) => e.key === 'Enter' && draft !== price && onCommit(draft)}><MoneyField label="Price" value={draft} onChange={setDraft} hint="Material and labor, before margin. The finish is added on top." /></div>
}

/** Settings of the selected shapes. Sizes and moves apply to all of them as one body. */
export function BlockInspector({ block }: { block: Block }) {
  const { floor, catalog, commit, select, removeSelection, blockIds } = useStudio()
  const chosen = blocksOf(floor).filter((b) => blockIds.includes(b.id))
  const size = blockSize(chosen)
  const totals = chosen.map((b) => blockQuantities(b, blocksOf(floor))).reduce((a, b) => ({ surfaceM2: a.surfaceM2 + b.surfaceM2, volumeM3: a.volumeM3 + b.volumeM3 }))
  const patch = (label: string, change: Partial<Block>) => commit(label, (f) => editBlocks(f, blockIds, (b) => ({ ...b, ...change })))
  const resize = (side: 'w' | 'd' | 'h') => (value: number) => commit('Shape resized', (f) => resizeBlocks(f, blockIds, { [side]: value }))
  const move = (by: { x?: number; y?: number; z?: number }) => commit('Shape moved', (f) => moveParts(f, blockIds, { x: 0, y: 0, z: 0, ...by }).floor)
  const grouped = chosen.length > 1 && chosen.every((b) => b.group && b.group === chosen[0]!.group)
  const rate = block.rate
  // One body in several parts is bought once, so the unit price sits on its first part.
  const setRate = (next: Block['rate']) => commit('Shape price changed', (f) => editBlocks(f, blockIds, (b) => ({ ...b, rate: next?.per === 'unit' && grouped && b.id !== chosen[0]!.id ? null : next })))
  return (
    <>
      {chosen.length === 1 || grouped
        ? <NameField key={block.name} label="Name" value={block.name} onCommit={(name) => patch('Shape renamed', { name })} />
        : <p className="text-sm font-semibold">{chosen.length} shapes selected</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => commit('Shape rotated', (f) => turnParts(f, blockIds, size.center, 90).floor)}><RotateCw aria-hidden className="size-3.5" />Rotate</Button>
        <Button size="sm" onClick={() => commit('Shape mirrored', (f) => mirrorBlocks(f, blockIds))}><FlipHorizontal2 aria-hidden className="size-3.5" />Mirror</Button>
        <Button size="sm" onClick={() => {
          const copy = moveParts(floor, blockIds, { x: size.w + 200, y: 0, z: 0 }, true)
          commit('Shape duplicated', () => copy.floor)
          select({ type: 'block', id: copy.ids[0]! }, copy.ids.slice(1))
        }}><Copy aria-hidden className="size-3.5" />Duplicate</Button>
        {chosen.length > 1 && !grouped && <Button size="sm" title="G key" onClick={() => commit('Shapes grouped', (f) => groupBlocks(f, blockIds))}><Group aria-hidden className="size-3.5" />Group</Button>}
        {grouped && <Button size="sm" onClick={() => patch('Group taken apart', { group: null })}><Ungroup aria-hidden className="size-3.5" />Ungroup</Button>}
        <Button size="sm" variant="danger" onClick={removeSelection} title="Delete key"><Trash2 aria-hidden className="size-3.5" />Delete</Button>
      </div>
      {chosen.some((b) => b.height === 0) && <p className="rounded-xl bg-info-soft p-3 text-sm text-info">A flat face is not in the estimate or the BIM model yet. Pull it up with Push/Pull or type a height.</p>}
      <div className="grid grid-cols-3 gap-2">
        <NumberField compact label="Width" unit="mm" min={1} step={10} value={size.w} onCommit={resize('w')} />
        <NumberField compact label="Depth" unit="mm" min={1} step={10} value={size.d} onCommit={resize('d')} />
        <NumberField compact label="Height" unit="mm" min={1} step={10} value={size.h} onCommit={resize('h')} />
        <NumberField compact label="X position" unit="mm" step={10} value={size.x} onCommit={(x) => move({ x: x - size.x })} />
        <NumberField compact label="Y position" unit="mm" step={10} value={size.y} onCommit={(y) => move({ y: y - size.y })} />
        <NumberField compact label="Above floor" unit="mm" min={0} step={10} value={size.bottom} onCommit={(z) => move({ z: z - size.bottom })} />
      </div>
      <Facts rows={[['Surface', squareMeters(totals.surfaceM2)], ['Volume', `${number(totals.volumeM3)} m³`]]} />
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Price of the body</h3>
        <Tabs label="Price unit" value={rate?.per ?? 'unit'} onChange={(per) => setRate({ per, price: rate?.price ?? 0 })} options={UNITS} />
        <PriceField key={`${rate?.per}-${rate?.price}`} price={rate?.price ?? 0} onCommit={(price) => setRate(price > 0 ? { per: rate?.per ?? 'unit', price } : null)} />
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Finish</h3>
        {!block.materialId && <ColorField color={block.color} onChange={(color) => patch('Shape color changed', { color })} />}
        <MaterialList options={catalog.materials} value={block.materialId} onPick={(materialId) => patch('Shape finish changed', { materialId })} describe={(m) => (m.pricePerM2 ? `${rupiah((m.pricePerM2 + m.laborPerM2) * totals.surfaceM2 * (1 + m.waste))} for ${squareMeters(totals.surfaceM2)}` : 'No price per m²')} />
      </section>
    </>
  )
}

export function MeasurementInspector({ id }: { id: string }) {
  const { floor, removeSelection } = useStudio()
  const { a, b } = measurementsOf(floor).find((m) => m.id === id)!
  return (
    <>
      <Facts rows={[['Length', meters(gap3(a, b))], ['Along X', meters(Math.abs(b.x - a.x))], ['Along Y', meters(Math.abs(b.y - a.y))], ['Height difference', meters(Math.abs(b.z - a.z))]]} />
      <Button size="sm" variant="danger" onClick={removeSelection} title="Delete key"><Trash2 aria-hidden className="size-3.5" />Delete</Button>
    </>
  )
}
