import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from './Button'

interface DialogProps {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  /** `side` slides in from the right for record forms. */
  variant?: 'center' | 'side'
}

/** Native modal dialog: the browser traps focus, closes on Escape and returns focus on close. */
export function Dialog({ title, description, onClose, children, variant = 'center' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    // showModal focuses the close button. A form should start at its first field.
    dialog?.querySelector<HTMLElement>('input, textarea, select')?.focus()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onPointerDown={(e) => {
        // The empty part and the scrollbar of the panel are the dialog element too, so only a press outside its box closes it.
        const box = e.currentTarget.getBoundingClientRect()
        const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom
        if (e.target === ref.current && !inside) onClose()
      }}
      className={cn(
        'bg-card text-fg shadow-float backdrop:bg-black/40',
        variant === 'center' ? 'm-auto w-[min(30rem,calc(100vw-2rem))] animate-rise rounded-hero' : 'my-0 mr-0 ml-auto h-dvh max-h-none w-[min(30rem,100vw)] animate-fade sm:rounded-l-hero',
      )}
    >
      <div className="flex max-h-[inherit] flex-col p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          <Button variant="soft" size="icon-sm" aria-label="Close" onClick={onClose}>
            <X aria-hidden className="size-4" />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
