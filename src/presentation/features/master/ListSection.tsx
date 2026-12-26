import { useState } from 'react'
import { ChevronDown, ListPlus, Search } from 'lucide-react'
import { Link } from 'react-router'
import { plural } from '@/lib/format'
import { LISTS, type ListEntry, type ListKind, type ListUse } from '@/domain/lists'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Input } from '../../ui/Field'
import { Labeled } from '../../ui/Labeled'
import { EmptyState } from '../../ui/States'
import { DeleteDialog } from './DeleteDialog'
import { RowActions } from './RowActions'

const linkTo = ({ area, id, name }: ListUse) => (area === 'projects' || area === 'invoices' ? `/${area}/${id}` : `/master?kind=${area}&q=${encodeURIComponent(name)}`)

export function EntryForm({ kind, entry, onClose, onSaved }: { kind: ListKind; entry: ListEntry | null; onClose: () => void; onSaved: () => void }) {
  const { lists } = useServices()
  const act = useAction()
  const [name, setName] = useState(entry?.name ?? '')
  const { one } = LISTS[kind]
  return (
    <Dialog title={entry ? `Rename ${one}` : `Add ${one}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
        <Labeled label="Name" hint={entry?.used.length ? `The new name also applies in ${plural(entry.used.length, 'record')}.` : undefined}><Input value={name} onChange={(e) => setName(e.target.value)} /></Labeled>
        <Button type="submit" variant="accent" singleFlight className="w-full" onClick={async () => {
          if (await act(() => (entry ? lists.rename(kind, entry.name, name) : lists.add(kind, name)), `${name.trim()} saved`)) onSaved()
        }}>Save {one}</Button>
      </form>
    </Dialog>
  )
}

/** One list of choices: search, add, rename and delete, with the records that use each choice. */
export function ListSection({ kind, entries, query, onQuery, onAdd, onChanged }: { kind: ListKind; entries: ListEntry[]; query: string; onQuery: (query: string) => void; onAdd: () => void; onChanged: () => void }) {
  const { lists } = useServices()
  const act = useAction()
  const [editing, setEditing] = useState<ListEntry | null>(null)
  const [deleting, setDeleting] = useState<ListEntry | null>(null)
  const { label, one, hint } = LISTS[kind]
  const rows = entries.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase()))
  const changed = () => {
    setEditing(null)
    setDeleting(null)
    onChanged()
  }
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{hint}</p>
        <Input className="w-full sm:w-72" aria-label={`Search ${label.toLowerCase()}`} placeholder="Search name" icon={<Search aria-hidden className="size-4" />} value={query} onChange={(e) => onQuery(e.target.value)} />
      </div>
      {rows.length === 0 ? (
        <div className="mt-4"><EmptyState title={`No matching ${label.toLowerCase()}`} action={<Button size="sm" onClick={onAdd}><ListPlus aria-hidden className="size-3.5" />Add {one}</Button>} /></div>
      ) : (
        <ul aria-label={label} className="mt-2 divide-y divide-line">
          {rows.map((entry) => (
            <li key={entry.name} data-motion="row" className="flex items-start gap-3 py-2">
              {entry.used.length === 0 ? (
                <span className="flex min-h-9 min-w-0 flex-1 items-center justify-between gap-3"><span className="truncate text-sm font-semibold">{entry.name}</span><span className="shrink-0 text-xs text-muted">Not used yet</span></span>
              ) : (
                <details className="group min-w-0 flex-1">
                  <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                    <span className="truncate text-sm font-semibold">{entry.name}</span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted tabular">Used in {entry.used.length}<ChevronDown aria-hidden className="size-3.5 transition-transform group-open:rotate-180" /></span>
                  </summary>
                  <ul className="mt-1 mb-2 flex flex-wrap gap-1.5">
                    {entry.used.map((use) => <li key={use.id}><Link to={linkTo(use)} className="flex min-h-9 items-center rounded-full bg-raised px-3 text-xs font-medium hover:bg-control">{use.name}</Link></li>)}
                  </ul>
                </details>
              )}
              <RowActions name={entry.name} onEdit={() => setEditing(entry)} onDelete={() => setDeleting(entry)} />
            </li>
          ))}
        </ul>
      )}
      {editing && <EntryForm kind={kind} entry={editing} onClose={() => setEditing(null)} onSaved={changed} />}
      {deleting && <DeleteDialog name={deleting.name} one={one} used={deleting.used} onClose={() => setDeleting(null)} onDelete={async () => {
        if (await act(() => lists.remove(kind, deleting.name), `${deleting.name} deleted`)) changed()
      }} />}
    </>
  )
}
