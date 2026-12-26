import { useId, useState } from 'react'
import { Building2, Download, ExternalLink, FileUp, ListChecks, Plus, Search, Truck, UserRound } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { newId } from '@/lib/id'
import { toCsv } from '@/lib/csv'
import { plural } from '@/lib/format'
import { DETAIL_LIST, LIST_KINDS, LISTS } from '@/domain/lists'
import { IMPORT_COLUMNS, MASTER, MASTER_KINDS, masterCells, workOf, type MasterKind, type MasterRecord, type Use } from '@/domain/master'
import { useAction } from '../../hooks/useAction'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card } from '../../ui/Card'
import { Dialog } from '../../ui/Dialog'
import { DisciplineFilter } from '../../ui/DisciplineFilter'
import { download } from '../../ui/download'
import { Input } from '../../ui/Field'
import { FilterChips } from '../../ui/FilterChips'
import { Labeled } from '../../ui/Labeled'
import { PageHeader } from '../../ui/PageHeader'
import { RemoveButton } from '../../ui/RemoveButton'
import { CardSkeleton, EmptyState, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { DeleteDialog } from './DeleteDialog'
import { EntryForm, ListSection } from './ListSection'
import { RowActions } from './RowActions'
import { SkillTags } from './SkillTags'
import { useListNames } from './useListNames'
import { WorkFields } from './WorkFields'

interface Row {
  record: MasterRecord
  used: Use[]
}

const ICON = { clients: Building2, employees: UserRound, suppliers: Truck }
const usage = (kind: MasterKind, count: number) => (count ? plural(count, kind === 'suppliers' ? 'item' : 'project') : 'Not used yet')

function RecordForm({ kind, row, onClose, onSaved }: { kind: MasterKind; row: Row | null; onClose: () => void; onSaved: () => void }) {
  const { master } = useServices()
  const act = useAction()
  const [draft, setDraft] = useState<MasterRecord>(() => row?.record ?? { id: newId('master'), name: '', detail: '', phone: '', email: '', address: '' })
  const suggestions = useId()
  const details = useListNames(DETAIL_LIST[kind])
  const set = (patch: Partial<MasterRecord>) => setDraft((d) => ({ ...d, ...patch }))
  const { one, detail } = MASTER[kind]
  const used = row?.used ?? []
  return (
    <Dialog variant="side" title={row ? row.record.name : `Add ${one}`} onClose={onClose}>
      <div className="space-y-4 overflow-y-auto p-1">
        <Labeled label="Name" hint={used.length ? `The new name also applies in ${usage(kind, used.length)}. Locked revisions keep the old name.` : undefined}><Input value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Labeled>
        <Labeled label={detail}>
          <Input list={suggestions} value={draft.detail} onChange={(e) => set({ detail: e.target.value })} />
          <datalist id={suggestions}>{details.map((s) => <option key={s} value={s} />)}</datalist>
        </Labeled>
        <Labeled label="Phone"><Input type="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} /></Labeled>
        <Labeled label="Email"><Input type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} /></Labeled>
        <Labeled label="Address"><Input value={draft.address} onChange={(e) => set({ address: e.target.value })} /></Labeled>
        {kind === 'employees' && <WorkFields work={workOf(draft)} onChange={(patch) => setDraft((d) => ({ ...d, work: { ...workOf(d), ...patch } }))} />}
        <Button variant="accent" singleFlight className="w-full" onClick={async () => {
          if (await act(() => master.save(kind, draft), `${draft.name} saved`)) onSaved()
        }}>Save {one}</Button>
        {kind === 'clients' && row && (
          <div className="flex flex-wrap gap-2">
            <Link to={`/portal/${row.record.id}`} className={buttonStyles({ size: 'sm', variant: 'ink' })}><ExternalLink aria-hidden className="size-3.5" />Client portal</Link>
            <Link to={`/finance?tab=contracts&q=${encodeURIComponent(row.record.name)}`} className={buttonStyles({ size: 'sm' })}>Contract</Link>
            <Link to={`/finance?tab=invoices&q=${encodeURIComponent(row.record.name)}`} className={buttonStyles({ size: 'sm' })}>Invoice</Link>
          </div>
        )}
        {used.length > 0 && (
          <section>
            <h3 className="mb-1 text-xs font-semibold text-body">Used in</h3>
            <ul className="text-sm">
              {used.slice(0, 8).map((u) => (
                <li key={u.id}><Link to={kind === 'suppliers' ? `/catalog?view=${u.view}&q=${encodeURIComponent(u.name)}` : `/projects/${u.id}`} className="-mx-2 flex min-h-11 items-center rounded-xl px-2 hover:bg-raised">{u.name}</Link></li>
              ))}
            </ul>
            {used.length > 8 && <p className="text-xs text-muted">and {used.length - 8} more</p>}
          </section>
        )}
        {row && used.length === 0 && <RemoveButton label={`Delete ${one}`} warning={`${row.record.name} will leave the ${one} list.`} onRemove={async () => {
          if (await act(() => master.remove(kind, row.record), `${row.record.name} deleted`)) onSaved()
        }} />}
      </div>
    </Dialog>
  )
}

export function MasterPage() {
  const { master, lists } = useServices()
  const act = useAction()
  const { data: all, error, reload } = useResource('master', async () => ({ records: await master.list(), lists: await lists.all() }))
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<{ row: Row | null } | null>(null)
  const [deleting, setDeleting] = useState<Row | null>(null)
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!all) return <CardSkeleton lines={8} />
  const data = all.records

  const list = LIST_KINDS.find((k) => k === params.get('kind'))
  const kind = MASTER_KINDS.find((k) => k === params.get('kind')) ?? 'clients'
  const query = params.get('q') ?? ''
  const type = params.get('type') ?? ''
  const set = (key: string, value: string) => setParams((p) => {
    if (value) p.set(key, value)
    else p.delete(key)
    return p
  }, { replace: true })
  const found = data[kind].filter(({ record: r }) => `${r.name} ${r.detail} ${r.phone} ${r.email} ${r.address} ${workOf(r).skills.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
  const discipline = kind === 'employees' ? (params.get('for') ?? '') : ''
  const typed = found.filter((r) => !type || r.record.detail === type)
  const rows = typed.filter((r) => !discipline || workOf(r.record).disciplines.some((d) => d === discipline))
  const types = [...new Set(data[kind].map((r) => r.record.detail).filter(Boolean))].sort()
  const { label, one, detail } = MASTER[kind]
  const Icon = list ? ListChecks : ICON[kind]
  const changed = () => {
    setOpen(null)
    setDeleting(null)
    void reload()
  }

  return (
    <>
      <PageHeader
        icon={<Icon className="size-6" />}
        kicker={`Master data, ${plural(list ? all.lists[list].length : data[kind].length, 'record')}`}
        title={list ? LISTS[list].label : label}
        actions={
          <>
            {!list && <Link to={`/import?kind=${kind}`} className={buttonStyles({ variant: 'card' })}><FileUp aria-hidden className="size-4" />Import CSV</Link>}
            <Button variant="accent" onClick={() => setOpen({ row: null })}><Plus aria-hidden className="size-4" />Add {list ? LISTS[list].one : one}</Button>
          </>
        }
      />
      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Tabs className="no-scrollbar max-w-full shrink overflow-x-auto" label="Data type" value={list ? 'lists' : kind} onChange={(k) => setParams({ kind: k === 'lists' ? LIST_KINDS[0]! : k }, { replace: true })} options={[...MASTER_KINDS.map((k) => ({ value: k, label: MASTER[k].label })), { value: 'lists' as const, label: 'Lists' }]} />
          {!list && <Input className="w-full sm:ml-auto sm:w-72" aria-label={`Search ${one}s`} placeholder={kind === 'employees' ? 'Search name or skill' : 'Search name, phone or email'} icon={<Search aria-hidden className="size-4" />} value={query} onChange={(e) => set('q', e.target.value)} />}
        </div>
        {list ? (
          <>
            <FilterChips look="line" label="List" value={list} onChange={(k) => setParams({ kind: k }, { replace: true })} options={LIST_KINDS.map((k) => ({ value: k, label: LISTS[k].label, count: all.lists[k].length }))} />
            <ListSection key={list} kind={list} entries={all.lists[list]} query={query} onQuery={(q) => set('q', q)} onAdd={() => setOpen({ row: null })} onChanged={changed} />
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FilterChips label={detail} value={type} onChange={(v) => set('type', v)} options={[{ value: '', label: 'All', count: found.length }, ...types.map((t) => ({ value: t, label: t, count: found.filter((r) => r.record.detail === t).length }))]} />
              {rows.length > 0 && <Button size="sm" onClick={() => download(`${kind}.csv`, toCsv([IMPORT_COLUMNS[kind], ...rows.map(({ record }) => masterCells(kind, record))]))}><Download aria-hidden className="size-3.5" />Download CSV</Button>}
            </div>
            {kind === 'employees' && <div className="mt-2"><DisciplineFilter look="line" value={discipline} onChange={(v) => set('for', v)} counts={typed.flatMap((r) => workOf(r.record).disciplines)} total={typed.length} /></div>}
            {rows.length === 0 ? (
              <div className="mt-4">
                {data[kind].length === 0
                  ? <EmptyState title={`No ${one}s yet`} action={<Button size="sm" variant="accent" onClick={() => setOpen({ row: null })}>Add {one}</Button>} />
                  : <EmptyState title={`No matching ${one}s`} action={<Button size="sm" onClick={() => setParams({ kind }, { replace: true })}>Clear filters</Button>} />}
              </div>
            ) : (
              <ul aria-label={label} className="mt-2 divide-y divide-line">
                {rows.map((row) => (
                  <li key={row.record.id} data-motion="row" className="flex items-center gap-1">
                    <button type="button" onClick={() => setOpen({ row })} className="-ml-2 grid min-w-0 flex-1 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-xl px-2 py-3 text-left hover:bg-raised md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_7rem]">
                      <span className="min-w-0"><span className="block truncate text-sm font-semibold">{row.record.name}</span><span className="block truncate text-xs text-muted">{row.record.detail || `No ${detail.toLowerCase()} yet`}</span>{kind === 'employees' && <SkillTags work={workOf(row.record)} className="mt-1.5" />}</span>
                      <span className="min-w-0 text-sm max-md:hidden"><span className="block truncate tabular">{row.record.phone || 'No phone yet'}</span><span className="block truncate text-xs text-muted">{row.record.email || row.record.address}</span></span>
                      <span className="text-right text-xs text-muted tabular">{usage(kind, row.used.length)}</span>
                    </button>
                    <RowActions name={row.record.name} onEdit={() => setOpen({ row })} onDelete={() => setDeleting(row)} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Card>
      {open && list && <EntryForm kind={list} entry={null} onClose={() => setOpen(null)} onSaved={changed} />}
      {open && !list && <RecordForm key={open.row?.record.id ?? 'new'} kind={kind} row={open.row} onClose={() => setOpen(null)} onSaved={changed} />}
      {deleting && <DeleteDialog name={deleting.record.name} one={one} used={deleting.used} onClose={() => setDeleting(null)} onDelete={async () => {
        if (await act(() => master.remove(kind, deleting.record), `${deleting.record.name} deleted`)) changed()
      }} />}
    </>
  )
}
