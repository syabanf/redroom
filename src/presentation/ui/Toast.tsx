import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { CircleCheck, Info, TriangleAlert } from 'lucide-react'
import { ToastContext, type Notify, type ToastItem } from './useToast'

const ICON: Record<ToastItem['tone'], { icon: typeof Info; className: string }> = {
  success: { icon: CircleCheck, className: 'mt-0.5 size-4' },
  info: { icon: Info, className: 'mt-0.5 size-4' },
  // The toast sits on the invert surface, where the warning token loses contrast, so the icon carries the tone.
  warning: { icon: TriangleAlert, className: 'mt-0.5 size-4' },
  danger: { icon: TriangleAlert, className: 'mt-0.5 size-4 text-accent' },
}

let nextId = 1

/** Every mutation ends in a toast: past-tense title, the record in the description. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const layer = useRef<HTMLDivElement>(null)

  // An open dialog covers everything outside the browser's top layer. Opening the popover again puts it above that dialog.
  useLayoutEffect(() => {
    const popover = layer.current
    if (!popover?.showPopover || items.length === 0) return
    if (popover.matches(':popover-open')) popover.hidePopover()
    popover.showPopover()
  }, [items])

  const notify = useCallback<Notify>(({ tone = 'success', ...toast }) => {
    const id = nextId++
    setItems((list) => [...list.slice(-2), { id, tone, ...toast }])
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3600)
  }, [])

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div ref={layer} popover="manual" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-auto bottom-24 z-[60] m-0 flex w-auto max-w-none flex-col items-center gap-2 overflow-visible border-0 bg-transparent px-4 py-0 md:bottom-6">
        {items.map((t) => {
          const { icon: Icon, className } = ICON[t.tone]
          return (
            <div
              key={t.id}
              role="status"
              className="pointer-events-auto flex w-full max-w-sm animate-rise items-start gap-3 rounded-panel bg-invert px-4 py-3 text-on-invert shadow-float"
            >
              <Icon aria-hidden className={className} />
              <div className="min-w-0">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.description && <p className="text-xs opacity-70">{t.description}</p>}
              </div>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
