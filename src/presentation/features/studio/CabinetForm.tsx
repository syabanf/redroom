import type { ReactNode } from 'react'
import { number, rupiah } from '@/lib/format'
import { BOARD, buildCabinet, CABINET_LABEL, cabinetProblem, HANDLE, HINGE, PLINTH, type Board, type CabinetSpec, type CabinetType, type Handle, type Hinge } from '@/domain/cabinet'
import type { Catalog } from '@/domain/catalog'
import { Select } from '../../ui/Field'
import { Labeled, NumberField } from '../../ui/Labeled'

const labels = (map: Record<string, { label: string }>) => Object.entries(map).map(([value, { label }]) => ({ value, label }))

/** Inputs of a parametric cabinet with its live production cost. */
export function CabinetForm({ spec, catalog, onChange, action }: { spec: CabinetSpec; catalog: Catalog; onChange: (spec: CabinetSpec) => void; action?: (invalid: boolean) => ReactNode }) {
  const set = (patch: Partial<CabinetSpec>) => onChange({ ...spec, ...patch })
  const problem = cabinetProblem(spec)
  const finishes = catalog.materials.filter((m) => m.kind === 'finish')
  const build = problem ? null : buildCabinet(spec, finishes.find((f) => f.id === spec.finishId), catalog.workshop)
  return (
    <div className="space-y-4">
      <Labeled label="Type"><Select className="w-full" options={Object.entries(CABINET_LABEL).map(([value, label]) => ({ value, label }))} value={spec.type} onChange={(e) => set({ type: e.target.value as CabinetType })} /></Labeled>
      <div className="grid grid-cols-3 gap-2">
        <NumberField compact label="Length" unit="mm" step={50} value={spec.width} onCommit={(width) => set({ width })} />
        <NumberField compact label="Depth" unit="mm" step={10} value={spec.depth} onCommit={(depth) => set({ depth })} />
        <NumberField compact label="Height" unit="mm" step={10} value={spec.height} onCommit={(height) => set({ height })} />
        <NumberField compact label="Doors" min={0} max={12} value={spec.doors} onCommit={(doors) => set({ doors: Math.round(doors) })} />
        <NumberField compact label="Drawers" min={0} max={8} value={spec.drawers} onCommit={(drawers) => set({ drawers: Math.round(drawers) })} />
        <NumberField compact label="Shelves" min={0} max={10} value={spec.shelves} onCommit={(shelves) => set({ shelves: Math.round(shelves) })} />
        {spec.doors === 0 && <NumberField compact label="Open columns" min={0} max={8} value={spec.sections ?? 0} onCommit={(sections) => set({ sections: Math.round(sections) })} />}
        {spec.type !== 'wall' && <NumberField compact label="Plinth" unit="mm" min={0} max={300} step={10} value={spec.plinth ?? PLINTH} onCommit={(plinth) => set({ plinth })} />}
      </div>
      <Labeled label="Board"><Select className="w-full" options={labels(BOARD)} value={spec.board} onChange={(e) => set({ board: e.target.value as Board })} /></Labeled>
      <Labeled label="Finish"><Select className="w-full" options={finishes.map((f) => ({ value: f.id, label: f.name }))} value={spec.finishId} onChange={(e) => set({ finishId: e.target.value })} /></Labeled>
      <Labeled label="Hinge"><Select className="w-full" options={labels(HINGE)} value={spec.hinge} onChange={(e) => set({ hinge: e.target.value as Hinge })} /></Labeled>
      <Labeled label="Handle"><Select className="w-full" options={labels(HANDLE)} value={spec.handle} onChange={(e) => set({ handle: e.target.value as Handle })} /></Labeled>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
        <input type="checkbox" className="size-5 accent-accent" checked={spec.countertop} onChange={(e) => set({ countertop: e.target.checked })} />
        Use a countertop
      </label>
      {problem && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{problem}</p>}
      {build && (
        <dl className="space-y-1.5 rounded-2xl bg-raised p-3 text-sm">
          {([['Board', build.cost.board], ['Finish and edging', build.cost.finish + build.cost.edging], ['Hardware', build.cost.hardware], [`Labor ${number(build.hours)} hours`, build.cost.labor]] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="tabular">{rupiah(v)}</dd></div>
          ))}
          <div className="flex justify-between gap-3 border-t border-line-strong pt-1.5 font-semibold"><dt>Production cost</dt><dd className="tabular">{rupiah(build.cost.total)}</dd></div>
        </dl>
      )}
      {action?.(problem !== null)}
    </div>
  )
}
