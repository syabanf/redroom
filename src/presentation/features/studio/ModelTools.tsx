import { useEffect, useRef, useState } from 'react'
import { Copy } from 'lucide-react'
import { cn } from '@/lib/cn'
import { enter, useReadout } from '../../three/measureBox'
import { MaterialSwatch } from '../../three/AssetPicture'
import { MODEL_TOOLS } from './modelToolList'
import { useStudio } from './useStudio'

/** The drawing tools, two in a row like the large tool set in SketchUp. A strip on phones. */
export function ModelToolbar() {
  const { modelTool, setModelTool, copying, setCopying } = useStudio()
  return (
    <div role="toolbar" aria-label="3D tools" className="no-scrollbar z-7 flex gap-1 overflow-auto rounded-2xl bg-card p-1 shadow-float max-md:order-last max-md:w-full md:grid md:grid-cols-2">
      {MODEL_TOOLS.map(({ id, label, key, icon: Icon }) => (
        <button key={id} type="button" aria-label={label} title={`${label} (${key})`} aria-pressed={modelTool === id} onClick={() => setModelTool(id)} className={cn('grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl md:size-10', modelTool === id ? 'bg-accent text-white' : 'text-body hover:bg-raised')}><Icon aria-hidden className="size-4.5" /></button>
      ))}
      <button type="button" aria-label="Copy" title="Leave a copy behind when moving or turning (Alt)" aria-pressed={copying} disabled={modelTool !== 'move' && modelTool !== 'rotate'} onClick={() => setCopying(!copying)} className={cn('grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl disabled:cursor-default disabled:opacity-35 md:size-10', copying ? 'bg-invert text-on-invert' : 'text-body enabled:hover:bg-raised')}><Copy aria-hidden className="size-4.5" /></button>
    </div>
  )
}

function PaintChoice() {
  const { catalog, paintId, setPaintId } = useStudio()
  return (
    <div role="group" aria-label="Paint material" className="no-scrollbar flex max-w-full gap-1 overflow-x-auto">
      {catalog.materials.map((m) => (
        <button key={m.id} type="button" title={m.name} aria-label={m.name} aria-pressed={paintId === m.id} onClick={() => setPaintId(m.id)} className={cn('shrink-0 cursor-pointer rounded-lg p-0.5', paintId === m.id && 'ring-2 ring-accent')}><MaterialSwatch key={m.color + m.texture} material={m} className="block size-9 rounded-md ring-1 ring-black/10" /></button>
      ))}
    </div>
  )
}

const STARTS = /^[0-9x*/.-]$/
const CONTINUES = /^[0-9x*/.,cm -]$/

/** Hint, live size and the box for an exact one. Typing works without clicking the box first. */
export function MeasureBox() {
  const { modelTool, catalog, paintId, copying } = useStudio()
  const readout = useReadout()
  const [typed, setTyped] = useState('')
  const [refused, setRefused] = useState(false)
  const tool = MODEL_TOOLS.find((t) => t.id === modelTool)!
  const change = (text: string) => {
    setTyped(text)
    setRefused(false)
  }
  const send = () => {
    if (!typed) return
    if (enter(typed)) change('')
    else setRefused(true)
  }
  const latest = useRef({ typed: '', change, send })
  useEffect(() => {
    // A refused size makes room for the next one.
    latest.current = { typed: refused ? '' : typed, change, send }
  })
  const takesSize = Boolean(tool.size)
  useEffect(() => {
    if (!takesSize) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog'))) return
      const { typed: now, change: set, send: go } = latest.current
      const key = e.key.toLowerCase()
      if ((now ? CONTINUES : STARTS).test(key)) set(now + key)
      else if (!now) return
      else if (key === 'backspace') set(now.slice(0, -1))
      else if (key === 'enter') go()
      else if (key === 'escape') set('')
      else return
      // Letters and Enter would also reach the tool shortcuts.
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    addEventListener('keydown', onKey, true)
    return () => removeEventListener('keydown', onKey, true)
  }, [takesSize])

  if (modelTool === 'select') return null
  const paint = catalog.materials.find((m) => m.id === paintId)
  const note = refused ? 'This size does not fit the running step.' : readout.note
  return (
    <div className="absolute inset-x-3 bottom-3 z-7 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-card px-3 py-2 shadow-float">
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-sm font-semibold">{tool.label}{copying && (modelTool === 'move' || modelTool === 'rotate') && ' a copy'}{paint && modelTool === 'paint' && `: ${paint.name}`}</p>
        <p role={refused || readout.problem ? 'alert' : undefined} className={cn('text-xs', refused || readout.problem ? 'text-danger' : 'text-muted')}>{note || (copying && modelTool === 'move' ? 'After a copy, type x4 to make four in a row or /4 to divide the distance.' : tool.hint)}</p>
      </div>
      {modelTool === 'paint' && <PaintChoice />}
      {tool.size && (
        <label className="flex h-10 items-center gap-2 rounded-xl border border-line-strong px-3 text-sm focus-within:outline-2 focus-within:outline-accent">
          <span className="text-xs text-muted">{tool.size}</span>
          <input value={typed} placeholder={readout.value || '–'} onChange={(e) => change(e.target.value)} onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') send()
            if (e.key === 'Escape') {
              change('')
              e.currentTarget.blur()
            }
          }} className="w-32 min-w-0 bg-transparent text-right text-base font-semibold outline-none tabular placeholder:text-fg md:text-sm" />
        </label>
      )}
    </div>
  )
}
