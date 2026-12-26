import { namesOf } from '@/domain/lists'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'

interface Props {
  name: string
  /** What it is called, such as "supplier". */
  one: string
  used: readonly { name: string }[]
  onClose: () => void
  onDelete: () => Promise<unknown>
}

/** Asks before a row is deleted. A row in use can’t go, so it says where to change it first. */
export function DeleteDialog({ name, one, used, onClose, onDelete }: Props) {
  const free = used.length === 0
  return (
    <Dialog title={free ? `Delete ${name}?` : `${name} is in use`} description={free ? `It will leave the ${one} list. This can’t be undone.` : `Used in ${namesOf(used)}. Choose another ${one} there, then delete this one.`} onClose={onClose}>
      <div className="flex gap-2">
        {free && <Button variant="danger" singleFlight onClick={onDelete}>Delete {one}</Button>}
        <Button onClick={onClose}>{free ? 'Cancel' : 'Close'}</Button>
      </div>
    </Dialog>
  )
}
