import { ArrowDown, ArrowUp, RotateCcw, RotateCw } from 'lucide-react'

const send = (code: string, on: boolean) => dispatchEvent(new CustomEvent('redroom-walk', { detail: { code, on } }))
const KEYS = [
  { code: 'ArrowLeft', label: 'Turn left', icon: RotateCcw },
  { code: 'KeyW', label: 'Forward', icon: ArrowUp },
  { code: 'KeyS', label: 'Back', icon: ArrowDown },
  { code: 'ArrowRight', label: 'Turn right', icon: RotateCw },
]

/** Hold-to-walk buttons for touch, and a reminder of the keys for everyone else. */
export function WalkPad() {
  return (
    <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
      <p className="rounded-full bg-ink/80 px-3 py-1.5 text-center text-xs whitespace-nowrap text-white max-md:hidden">Drag to look, W A S D or arrows to walk, click an item or wall for details</p>
      <div className="flex gap-1.5 rounded-2xl bg-ink p-1.5 shadow-float">
        {KEYS.map(({ code, label, icon: Icon }) => (
          <button
            key={code}
            type="button"
            aria-label={label}
            title={label}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              send(code, true)
            }}
            onPointerUp={() => send(code, false)}
            onPointerCancel={() => send(code, false)}
            onContextMenu={(e) => e.preventDefault()}
            className="grid size-11 cursor-pointer touch-none place-items-center rounded-xl text-white select-none hover:bg-white/10 active:bg-accent"
          >
            <Icon aria-hidden className="size-5" />
          </button>
        ))}
      </div>
    </div>
  )
}
