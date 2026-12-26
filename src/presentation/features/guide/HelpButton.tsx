import { lazy, Suspense, useState } from 'react'
import { CircleHelp } from 'lucide-react'
import { Button } from '../../ui/Button'
import type { ButtonSize } from '../../ui/buttonStyles'

const HelpSheet = lazy(() => import('./HelpSheet'))

/** Opens the instructions for the page on screen. The text loads on the first click. */
export function HelpButton({ size = 'icon-lg', className }: { size?: ButtonSize; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <span className={className}>
      <Button variant="card" size={size} aria-label="How to use this page" title="How to use this page" aria-haspopup="dialog" onClick={() => setOpen(true)}><CircleHelp aria-hidden className="size-5" /></Button>
      {open && <Suspense><HelpSheet onClose={() => setOpen(false)} /></Suspense>}
    </span>
  )
}
