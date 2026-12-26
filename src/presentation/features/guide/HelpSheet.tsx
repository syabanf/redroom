import { ArrowRight } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { useAccount } from '../../hooks/useAccount'
import { buttonStyles } from '../../ui/buttonStyles'
import { Dialog } from '../../ui/Dialog'
import { sectionsFor } from './content'
import { GuideBody } from './GuideBody'

/** How to use the page that is open. */
export default function HelpSheet({ onClose }: { onClose: () => void }) {
  const account = useAccount()
  const [first, ...rest] = sectionsFor(useLocation().pathname)
  return (
    <Dialog variant="side" title={first!.title} description={first!.summary} onClose={onClose}>
      <div className="space-y-6 overflow-y-auto p-1">
        <GuideBody section={first!} />
        {rest.map((section) => (
          <section key={section.id} className="space-y-4 border-t border-line pt-5">
            <div><h3 className="font-display text-base font-semibold">{section.title}</h3><p className="text-sm text-muted">{section.summary}</p></div>
            <GuideBody section={section} />
          </section>
        ))}
        {account.role !== 'client' && <Link to={`/guide#${first!.id}`} onClick={onClose} className={buttonStyles({ variant: 'ink', className: 'w-full' })}>Open the full guide<ArrowRight aria-hidden className="size-4" /></Link>}
      </div>
    </Dialog>
  )
}
