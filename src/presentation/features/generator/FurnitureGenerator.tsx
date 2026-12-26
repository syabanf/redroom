import { useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { newId } from '@/lib/id'
import { rupiah } from '@/lib/format'
import { cabinetProblem, type CabinetTemplate } from '@/domain/cabinet'
import type { Catalog } from '@/domain/catalog'
import { CONTENTS, finishesFor, PIECE, proposeFurniture, STYLE_LOOK, type Contents, type Piece, type Wishes } from '@/domain/generate'
import { CabinetPicture, MaterialSwatch } from '../../three/AssetPicture'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { MoneyField, NumberField } from '../../ui/Labeled'

const QUESTIONS = ['Which style do you like?', 'What furniture do you need?', 'How big is the space?', 'What should be inside?', 'Is there a cost limit?', 'Choose a proposal'] as const
const RESULT = QUESTIONS.length - 1

function Choice({ active, title, hint, children, onPick }: { active: boolean; title: string; hint?: string; children?: ReactNode; onPick: () => void }) {
  return (
    <li>
      <button type="button" aria-pressed={active} onClick={onPick} className={cn('flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl p-3 text-left transition-colors', active ? 'bg-invert text-on-invert' : 'bg-raised hover:bg-control')}>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span>{hint && <span className="block text-xs opacity-70">{hint}</span>}</span>
        {children}
      </button>
    </li>
  )
}

/** Asks what the client likes, one question at a time, then proposes three pieces the workshop can build. */
export function FurnitureGenerator({ catalog, initialStyle, pickLabel, onPick, onClose }: { catalog: Catalog; initialStyle?: string; pickLabel: string; onPick: (template: CabinetTemplate) => void; onClose: () => void }) {
  const [step, setStep] = useState(0)
  const [wishes, setWishes] = useState<Wishes>(() => ({ style: initialStyle ?? '', piece: 'wardrobe', contents: PIECE.wardrobe.contents, budget: 0, ...PIECE.wardrobe.size }))
  const heading = useRef<HTMLHeadingElement>(null)
  const set = (patch: Partial<Wishes>) => setWishes((w) => ({ ...w, ...patch }))
  const go = (next: number) => {
    setStep(next)
    // The pressed button leaves with its question, so focus moves to the new one.
    requestAnimationFrame(() => heading.current?.focus())
  }
  const answer = (patch: Partial<Wishes>) => {
    set(patch)
    go(step + 1)
  }
  const proposals = step === RESULT ? proposeFurniture(wishes, catalog) : []
  const problem = proposals.map((p) => cabinetProblem(p.template.spec)).find(Boolean)

  return (
    <Dialog variant="side" title="Create furniture" description={step === RESULT ? `${PIECE[wishes.piece].label}, ${wishes.style}, ${wishes.width} × ${wishes.depth} × ${wishes.height} mm` : `Question ${step + 1} of ${RESULT}`} onClose={onClose}>
      <div className="space-y-4 overflow-y-auto p-1">
        <h3 ref={heading} tabIndex={-1} className="font-display text-xl font-semibold outline-none">{QUESTIONS[step]}</h3>
        {step === 0 && (
          <ul className="space-y-2">
            {Object.entries(STYLE_LOOK).map(([style, look]) => (
              <Choice key={style} active={wishes.style === style} title={style} hint={look.hint} onPick={() => answer({ style })}>
                <span className="flex gap-1">{finishesFor(style, catalog).map((m) => <MaterialSwatch key={m.id} material={m} className="size-8 rounded-lg ring-1 ring-black/10" />)}</span>
              </Choice>
            ))}
          </ul>
        )}
        {step === 1 && (
          <ul className="space-y-2">
            {(Object.keys(PIECE) as Piece[]).map((piece) => <Choice key={piece} active={wishes.piece === piece} title={PIECE[piece].label} onPick={() => answer({ piece, contents: PIECE[piece].contents, ...PIECE[piece].size })} />)}
          </ul>
        )}
        {step === 2 && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <NumberField label="Width" unit="mm" min={300} max={6000} step={50} value={wishes.width} onCommit={(width) => set({ width })} />
              <NumberField label="Depth" unit="mm" min={200} max={900} step={10} value={wishes.depth} onCommit={(depth) => set({ depth })} />
              <NumberField label="Height" unit="mm" min={300} max={3000} step={10} value={wishes.height} onCommit={(height) => set({ height })} />
            </div>
            <p className="text-xs text-muted">The starting numbers are common sizes for {PIECE[wishes.piece].label.toLowerCase()}. Change them to fit the space you have.</p>
            <Button variant="accent" className="w-full" onClick={() => go(3)}>Next</Button>
          </>
        )}
        {step === 3 && (
          <ul className="space-y-2">
            {(Object.keys(CONTENTS) as Contents[]).map((contents) => <Choice key={contents} active={wishes.contents === contents} title={CONTENTS[contents].label} hint={CONTENTS[contents].hint} onPick={() => answer({ contents })} />)}
          </ul>
        )}
        {step === 4 && (
          <>
            <MoneyField label="Production cost limit" hint="Excludes margin and VAT. Leave it empty if there is none." value={wishes.budget} onChange={(budget) => set({ budget })} />
            <Button variant="accent" className="w-full" onClick={() => go(RESULT)}>See proposals</Button>
          </>
        )}
        {step === RESULT && (problem ? <p role="alert" className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{problem}</p> : (
          <ul className="space-y-3">
            {proposals.map(({ tier, template, cost, finish, build }) => {
              const over = wishes.budget > 0 ? cost - wishes.budget : 0
              return (
                <li key={tier} className="rounded-2xl bg-raised p-3">
                  <div className="flex gap-3">
                    <CabinetPicture spec={template.spec} finish={finish} className="block size-28 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold">{tier}</p>
                      <p className="text-lg font-bold tabular">{rupiah(cost)}</p>
                      <p className="mt-1 text-xs text-muted">{build}{finish && `, ${finish.name}`}</p>
                      {wishes.budget > 0 && <p className={cn('mt-1 text-xs font-semibold tabular', over > 0 ? 'text-danger' : 'text-success')}>{over > 0 ? `${rupiah(over)} over the limit` : 'Within the limit'}</p>}
                    </div>
                  </div>
                  <Button size="sm" variant="ink" className="mt-3 w-full" onClick={() => onPick({ ...template, id: newId('tpl') })}>{pickLabel}</Button>
                </li>
              )
            })}
          </ul>
        ))}
        {step > 0 && <Button variant="ghost" className="w-full" onClick={() => go(step - 1)}>Back</Button>}
      </div>
    </Dialog>
  )
}
