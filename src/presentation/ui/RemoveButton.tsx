import { useState } from 'react'
import { Button } from './Button'

/** Deletes in two steps inside a form: the first click states the consequence, the second acts. */
export function RemoveButton({ label, warning, onRemove }: { label: string; warning: string; onRemove: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <Button variant="ghost" className="w-full" onClick={() => setAsking(true)}>{label}</Button>
  return (
    <div className="rounded-2xl bg-danger-soft p-3 text-sm">
      <p>{warning} This can’t be undone.</p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="danger" autoFocus singleFlight onClick={onRemove}>Delete for good</Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
      </div>
    </div>
  )
}
