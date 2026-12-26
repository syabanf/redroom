import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { parseAmount } from '@/lib/format'
import { Input } from './Field'

/** A caption above one control. */
export function Labeled({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block min-w-0', className)}>
      <span className="mb-1.5 block text-xs font-semibold text-body">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

export function TextArea({ value, onChange, rows = 4, placeholder }: { value: string; onChange: (value: string) => void; rows?: number; placeholder?: string }) {
  return (
    <textarea
      value={value}
      rows={rows}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="block w-full resize-y rounded-field border border-line-strong bg-card px-4 py-3 text-base outline-accent placeholder:text-muted focus:outline-2 focus:outline-offset-2 md:text-sm"
    />
  )
}

interface NumberFieldProps {
  label: string
  value: number
  onCommit: (value: number) => void
  unit?: string
  min?: number
  max?: number
  step?: number
  compact?: boolean
  className?: string
}

/** Number input that commits on Enter, blur or arrow keys, so half-typed values never reach the model. */
export function NumberField({ label, value, onCommit, unit, min = -Infinity, max = Infinity, step = 1, compact = false, className }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? String(Math.round(value * 100) / 100)
  const commit = (raw: number) => {
    const next = Math.min(max, Math.max(min, raw))
    setDraft(null)
    if (Number.isFinite(next) && next !== value) onCommit(next)
  }
  return (
    <label className={cn('block min-w-0', className)}>
      <span className={cn('mb-1 block truncate font-semibold text-body', compact ? 'text-[11px]' : 'text-xs')}>{label}</span>
      <span className={cn('flex items-center gap-1 rounded-xl border border-line-strong bg-card focus-within:outline-2 focus-within:outline-accent', compact ? 'h-10 px-2.5 md:h-9' : 'h-11 px-3.5')}>
        <input
          inputMode="decimal"
          value={shown}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={() => draft !== null && commit(draft.trim() === '' ? value : parseAmount(draft))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(shown.trim() === '' ? value : parseAmount(shown))
            if (e.key === 'Escape' && draft !== null) {
              // The first Escape undoes the typing. Without this the dialog around the field closes as well.
              e.preventDefault()
              setDraft(null)
            }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              commit(value + (e.key === 'ArrowUp' ? step : -step))
            }
            e.stopPropagation()
          }}
          className="w-full min-w-0 bg-transparent text-base tabular outline-none md:text-sm"
        />
        {unit && <span className="shrink-0 text-xs text-muted">{unit}</span>}
      </span>
    </label>
  )
}

/** Colour picker with the hex beside it, because paint shops quote the code. */
export function ColorField({ color, onChange }: { color: string; onChange: (color: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div>
      <span className="mb-1.5 block text-xs font-semibold text-body">Color</span>
      <span className="flex gap-2">
        <input type="color" aria-label="Choose a color" value={color} onChange={(e) => onChange(e.target.value)} className="h-11 w-16 shrink-0 cursor-pointer rounded-xl border border-line-strong bg-card p-1" />
        <Input className="min-w-0 flex-1" aria-label="Hex code" value={draft ?? color.toUpperCase()} onBlur={() => setDraft(null)} onChange={(e) => {
          setDraft(e.target.value)
          const hex = e.target.value.trim().replace('#', '')
          if (/^[0-9a-f]{6}$/i.test(hex)) onChange(`#${hex.toLowerCase()}`)
        }} />
      </span>
    </div>
  )
}

/** Rupiah input with thousand separators while typing. */
export function MoneyField({ label, value, onChange, hint }: { label: string; value: number; onChange: (value: number) => void; hint?: string }) {
  return (
    <Labeled label={label} hint={hint}>
      <span className="flex h-11 items-center gap-2 rounded-field border border-line-strong bg-card px-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
        <span className="text-sm text-muted">Rp</span>
        <input
          inputMode="numeric"
          value={value ? value.toLocaleString('en-GB') : ''}
          placeholder="0"
          onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')))}
          onPaste={(e) => {
            // Copied amounts can end in ",00", which typing never does.
            const pasted = parseAmount(e.clipboardData.getData('text'))
            if (!(pasted > 0)) return
            e.preventDefault()
            onChange(Math.round(pasted))
          }}
          className="w-full min-w-0 bg-transparent text-base tabular outline-none md:text-sm"
        />
      </span>
    </Labeled>
  )
}
