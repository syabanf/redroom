import { useState } from 'react'
import { Glasses } from 'lucide-react'
import { useAction } from '../hooks/useAction'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { canEnterVr } from './vr'

/** Starts the headset view, or explains what is missing. */
export function VrButton({ onEnter }: { onEnter: () => Promise<unknown> }) {
  const act = useAction()
  const [missing, setMissing] = useState(false)
  return (
    <>
      <Button variant="card" size="sm" onClick={async () => {
        if (await canEnterVr()) await act(onEnter, 'VR is running')
        else setMissing(true)
      }}><Glasses aria-hidden className="size-4" />VR</Button>
      {missing && (
        <Dialog title="No VR headset found" description="Open this page in the browser of the headset, such as Meta Quest Browser, then press the VR button again." onClose={() => setMissing(false)}>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-body">
            <li>The address must use https. Headset browsers refuse http addresses on a local network.</li>
            <li>In VR: left stick to walk, right stick to turn, trigger to see the details of an item or wall.</li>
            <li>Without a headset, Walk mode shows the same rooms and details on this screen.</li>
          </ul>
        </Dialog>
      )}
    </>
  )
}
