import { useState } from 'react'
import { newId } from '@/lib/id'
import { rupiah } from '@/lib/format'
import { BOARD, buildCabinet, CABINET_LABEL, HANDLE, HINGE, type Board, type CabinetTemplate, type Handle, type Hinge, type Workshop } from '@/domain/cabinet'
import type { Catalog } from '@/domain/catalog'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { CabinetPicture } from '../../three/AssetPicture'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Input } from '../../ui/Field'
import { Labeled, MoneyField, NumberField } from '../../ui/Labeled'
import { RemoveButton } from '../../ui/RemoveButton'
import { CabinetForm } from '../studio/CabinetForm'

export function TemplateGrid({ templates, catalog, onOpen }: { templates: CabinetTemplate[]; catalog: Catalog; onOpen: (template: CabinetTemplate) => void }) {
  return (
    <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
      {templates.map((t) => {
        const finish = catalog.materials.find((m) => m.id === t.spec.finishId)
        return (
          <li key={t.id}>
            <button type="button" onClick={() => onOpen(t)} className="h-full w-full cursor-pointer rounded-2xl bg-raised p-3 text-left transition-colors hover:bg-control">
              <CabinetPicture spec={t.spec} finish={finish} className="mx-auto block aspect-square w-full max-w-40" />
              <span className="mt-2 block text-sm font-semibold">{t.name}</span>
              <span className="block text-xs text-muted tabular">{CABINET_LABEL[t.spec.type]}, {t.spec.width} × {t.spec.depth} × {t.spec.height} mm</span>
              <span className="mt-1 block text-sm font-semibold tabular">{rupiah(buildCabinet(t.spec, finish, catalog.workshop).cost.total)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function TemplateForm({ template, catalog, isNew, onClose, onSaved }: { template: CabinetTemplate; catalog: Catalog; isNew: boolean; onClose: () => void; onSaved: () => void }) {
  const services = useServices()
  const act = useAction()
  const [draft, setDraft] = useState(template)
  const save = async (next: CabinetTemplate) => {
    if (await act(() => services.catalog.saveCabinet(next), `${next.name} saved`)) onSaved()
  }
  return (
    <Dialog variant="side" title={isNew ? 'New custom furniture' : template.name} onClose={onClose}>
      <div className="space-y-4 overflow-y-auto p-1">
        <CabinetPicture spec={draft.spec} finish={catalog.materials.find((m) => m.id === draft.spec.finishId)} className="mx-auto block size-48 rounded-2xl bg-raised" />
        <Labeled label="Furniture name"><Input value={draft.name} placeholder="Shoe cabinet 120" onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Labeled>
        <CabinetForm spec={draft.spec} catalog={catalog} onChange={(spec) => setDraft({ ...draft, spec })} action={(invalid) => (
          <Button variant="accent" singleFlight className="w-full" disabled={invalid} onClick={() => save(draft)}>Save furniture</Button>
        )} />
        <p className="text-xs text-muted">Furniture already placed in projects stays as it is.</p>
        {!isNew && (
          <>
            <Button className="w-full" singleFlight onClick={() => save({ ...draft, id: newId('tpl'), name: `${draft.name} copy` })}>Save as a copy</Button>
            <RemoveButton label="Delete from catalog" warning={`${template.name} will leave the catalog.`} onRemove={async () => {
              if (await act(() => services.catalog.removeCabinet(template.id), `${template.name} deleted`)) onSaved()
            }} />
          </>
        )}
      </div>
    </Dialog>
  )
}

export function WorkshopForm({ workshop, onClose, onSaved }: { workshop: Workshop; onClose: () => void; onSaved: () => void }) {
  const { catalog } = useServices()
  const act = useAction()
  const [draft, setDraft] = useState(workshop)
  const set = (patch: Partial<Workshop>) => setDraft((d) => ({ ...d, ...patch }))
  return (
    <Dialog variant="side" title="Workshop prices" description="Used to price all custom furniture, including projects not locked in a revision." onClose={onClose}>
      <div className="space-y-4 overflow-y-auto p-1">
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(BOARD) as Board[]).map((b) => <MoneyField key={b} label={`${BOARD[b].label} per m²`} value={draft.board[b]} onChange={(v) => set({ board: { ...draft.board, [b]: v } })} />)}
          <MoneyField label="Back plywood per m²" value={draft.backPerM2} onChange={(backPerM2) => set({ backPerM2 })} />
          <MoneyField label="Edging per meter" value={draft.edgingPerM} onChange={(edgingPerM) => set({ edgingPerM })} />
          {(Object.keys(HINGE) as Hinge[]).map((h) => <MoneyField key={h} label={HINGE[h].label} value={draft.hinge[h]} onChange={(v) => set({ hinge: { ...draft.hinge, [h]: v } })} />)}
          {(Object.keys(HANDLE) as Handle[]).map((h) => <MoneyField key={h} label={HANDLE[h].label} value={draft.handle[h]} onChange={(v) => set({ handle: { ...draft.handle, [h]: v } })} />)}
          <MoneyField label="Drawer slides per set" value={draft.slide} onChange={(slide) => set({ slide })} />
          <MoneyField label="Countertop per meter" value={draft.countertopPerM} onChange={(countertopPerM) => set({ countertopPerM })} />
          <MoneyField label="Craftsman wage per hour" value={draft.hourlyRate} onChange={(hourlyRate) => set({ hourlyRate })} />
          <NumberField label="Board waste" unit="%" min={0} max={60} value={draft.waste * 100} onCommit={(v) => set({ waste: v / 100 })} />
        </div>
        <Button variant="accent" singleFlight className="w-full" onClick={async () => {
          if (await act(() => catalog.saveWorkshop(draft), 'Workshop prices saved')) onSaved()
        }}>Save prices</Button>
      </div>
    </Dialog>
  )
}
