import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '../../ui/Button'

/** Edit and delete at the end of a row. */
export function RowActions({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <span className="flex shrink-0 gap-1">
      <Button size="icon-sm" variant="ghost" aria-label={`Edit ${name}`} title="Edit" onClick={onEdit}><Pencil aria-hidden className="size-4" /></Button>
      <Button size="icon-sm" variant="ghost" aria-label={`Delete ${name}`} title="Delete" onClick={onDelete}><Trash2 aria-hidden className="size-4" /></Button>
    </span>
  )
}
