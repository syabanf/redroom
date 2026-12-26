import { AirVent, Droplets, Eye, EyeOff, FireExtinguisher, Landmark, Ruler, Sofa, Zap, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'
import { LAYER, LAYER_GROUPS, onlyLayers, withLayers, type LayerId, type LayerView } from '@/domain/layers'
import { SYSTEMS, type System } from '@/domain/mepCatalog'
import { Button } from './Button'
import { SYSTEM_COLOR } from './systemColor'

const ICON: Record<(typeof LAYER_GROUPS)[number]['id'], LucideIcon> = { building: Landmark, interior: Sofa, plumbing: Droplets, electrical: Zap, hvac: AirVent, fire: FireExtinguisher, notes: Ruler }
const isSystem = (layer: LayerId): layer is System => (SYSTEMS as readonly LayerId[]).includes(layer)

/** Switches for what a plan or a 3D view draws. `view` limits the list to one of them, `without` drops layers it has no use for. */
export function LayerList({ hidden, onChange, view, without = [] }: { hidden: readonly LayerId[]; onChange: (hidden: LayerId[]) => void; view?: LayerView; without?: readonly LayerId[] }) {
  const groups = LAYER_GROUPS
    .map((g) => ({ ...g, layers: g.layers.filter((l) => !without.includes(l) && (!view || LAYER[l].views.includes(view))) }))
    .filter((g) => g.layers.length > 0)
  const all = groups.flatMap((g) => g.layers)
  return (
    <div className="space-y-4">
      <Button size="sm" className="w-full" disabled={!all.some((l) => hidden.includes(l))} onClick={() => onChange(withLayers(hidden, all, true))}><Eye aria-hidden className="size-3.5" />Show all</Button>
      {groups.map(({ id, label, layers }) => {
        const Icon = ICON[id]
        const shown = layers.filter((l) => !hidden.includes(l)).length
        return (
          <section key={id} aria-label={label}>
            <div className="mb-1 flex items-center gap-2">
              <Icon aria-hidden className="size-4 text-muted" />
              <h3 className="mr-auto text-sm font-semibold">{label}</h3>
              <button type="button" onClick={() => onChange(onlyLayers(layers))} className="min-h-9 cursor-pointer rounded-lg px-1.5 text-xs font-medium text-muted hover:text-fg">Only this</button>
              <Button size="icon-sm" variant="ghost" aria-label={`${shown ? 'Hide' : 'Show'} all ${label}`} onClick={() => onChange(withLayers(hidden, layers, shown === 0))}>{shown ? <Eye aria-hidden className={cn('size-4', shown < layers.length && 'opacity-50')} /> : <EyeOff aria-hidden className="size-4" />}</Button>
            </div>
            <ul className="space-y-0.5">
              {layers.map((layer) => {
                const off = hidden.includes(layer)
                return (
                  <li key={layer}>
                    <button type="button" aria-pressed={!off} onClick={() => onChange(withLayers(hidden, [layer], off))} className={cn('flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 text-left text-sm hover:bg-raised md:min-h-9', off && 'text-muted')}>
                      {isSystem(layer) && <span aria-hidden className={cn('h-1 w-4 shrink-0 rounded-full', off && 'opacity-30')} style={{ background: SYSTEM_COLOR[layer] }} />}
                      <span className="mr-auto min-w-0 truncate">{LAYER[layer].label}</span>
                      {!view && <span className="shrink-0 text-[10px] font-semibold text-muted">{LAYER[layer].views.join(' ')}</span>}
                      {off ? <EyeOff aria-hidden className="size-4 shrink-0" /> : <Eye aria-hidden className="size-4 shrink-0" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

/** The same switches folded under one line, for pages where they are a side option. */
export function LayerFold(props: Parameters<typeof LayerList>[0]) {
  return (
    <details className="rounded-2xl bg-raised p-3">
      <summary className="cursor-pointer text-sm font-semibold">Layers</summary>
      <div className="mt-3"><LayerList {...props} /></div>
    </details>
  )
}
