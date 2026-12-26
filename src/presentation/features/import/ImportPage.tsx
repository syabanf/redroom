import { plural } from '@/lib/format'
import { useState } from 'react'
import { Download, FileSpreadsheet, FileUp } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { parseCsv, toCsv } from '@/lib/csv'
import { CATEGORY_LABEL } from '@/domain/catalog'
import { IMPORT_COLUMNS, IMPORT_LABEL, readImport, type ImportKind, type ImportRow } from '@/domain/master'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { Tag } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { Card, CardHeader } from '../../ui/Card'
import { download } from '../../ui/download'
import { FilterChips } from '../../ui/FilterChips'
import { PageHeader } from '../../ui/PageHeader'

const KINDS = Object.keys(IMPORT_LABEL) as ImportKind[]
const EXAMPLE: Record<ImportKind, string[]> = {
  clients: ['Budi Hartono', 'Individual', '0800 0000 010', 'budi@example.com', 'Kemang, South Jakarta'],
  employees: ['Tari Lestari', 'Drafter', '0800 0000 110', 'tari@example.com', 'Depok', 'Working drawings; 3D rendering', 'Interior design; Architecture', 'Permanent', '450000', '2024-03-01', 'SKK drafting'],
  suppliers: ['Mebel Sejahtera', 'Furniture', '021 0000 0040', 'mebel@example.com', 'Jepara'],
  paints: ['Interior paint, sky blue', 'BL-204', '#A9C4D6', '32000', '24000', 'Warna Prima'],
  assets: ['Rattan dining chair', 'KMR-01', CATEGORY_LABEL.chair, '480', '520', '820', '850000', '0', 'Karya Rotan', '14'],
}
const RESULT: Record<ImportKind, string> = { clients: '/master?kind=clients', employees: '/master?kind=employees', suppliers: '/master?kind=suppliers', paints: '/catalog?view=paints', assets: '/catalog' }

function DataImport({ kind, onKind }: { kind: ImportKind; onKind: (kind: ImportKind) => void }) {
  const { importRows } = useServices()
  const act = useAction()
  const [file, setFile] = useState<{ name: string; rows: ImportRow[] } | null>(null)
  const [done, setDone] = useState(0)
  const good = file?.rows.filter((r) => !r.problem).length ?? 0
  const columns = IMPORT_COLUMNS[kind]
  const clear = () => {
    setFile(null)
    setDone(0)
  }
  return (
    <Card>
      <CardHeader title="Data from Excel or Google Sheets" action={<Button size="sm" onClick={() => download(`template-${kind}.csv`, toCsv([columns, EXAMPLE[kind]]))}><Download aria-hidden className="size-3.5" />Template</Button>} />
      <FilterChips label="Data type" value={kind} onChange={(k) => {
        clear()
        onKind(k)
      }} options={KINDS.map((value) => ({ value, label: IMPORT_LABEL[value] }))} />
      <p className="mt-3 max-w-prose text-sm text-body">Save your worksheet as CSV. Redroom reads these columns: {columns.join(', ')}. Existing names are updated, new names are added.</p>
      <label className="mt-4 flex cursor-pointer flex-col items-center gap-2 rounded-panel border-2 border-dashed border-line-strong px-6 py-8 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent hover:bg-raised">
        <FileSpreadsheet aria-hidden className="size-6 text-muted" />
        <span className="text-sm font-semibold">{file ? file.name : `Choose a ${IMPORT_LABEL[kind].toLowerCase()} CSV`}</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (e) => {
          const picked = e.target.files?.[0]
          e.target.value = ''
          if (!picked) return
          clear()
          const result = await act(async () => {
            const rows = readImport(kind, parseCsv(await picked.text()))
            if (rows.length === 0) throw new Error('This file only has column titles. Start the data on the second row.')
            return rows
          })
          if (result) setFile({ name: picked.name, rows: result.value })
        }} />
      </label>
      {file && (
        <div className="mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm"><strong>{plural(good, 'row')} ready</strong>{file.rows.length > good && `, ${plural(file.rows.length - good, 'row')} skipped`}</p>
            {done
              ? <Link to={RESULT[kind]} className={buttonStyles({ variant: 'accent' })}>View {IMPORT_LABEL[kind].toLowerCase()}</Link>
              : <Button variant="accent" singleFlight disabled={good === 0} onClick={async () => {
                if (await act(() => importRows(kind, file.rows), `${plural(good, 'row')} of ${IMPORT_LABEL[kind].toLowerCase()} imported`)) setDone(good)
              }}>Import {plural(good, 'row')}</Button>}
          </div>
          <div className="max-h-96 overflow-auto rounded-2xl border border-line">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-raised text-xs text-muted">
                <tr>{['Row', 'Status', ...columns].map((c) => <th key={c} className="px-3 py-2 font-semibold whitespace-nowrap">{c}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {file.rows.map((r) => (
                  <tr key={r.line}>
                    <td className="px-3 py-2 tabular">{r.line}</td>
                    <td className="px-3 py-2"><Tag tone={r.problem ? 'danger' : 'success'}>{r.problem ?? (done ? 'Imported' : 'Ready')}</Tag></td>
                    {columns.map((c) => <td key={c} className="px-3 py-2 whitespace-nowrap">{c === 'Hex' && !r.problem && <span aria-hidden className="mr-2 inline-block size-4 rounded align-middle ring-1 ring-black/10" style={{ backgroundColor: `#${r.cells[c]!.replace('#', '')}` }} />}{r.cells[c]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  )
}

export function ImportPage() {
  const [params, setParams] = useSearchParams()
  const kind = KINDS.find((k) => k === params.get('kind')) ?? 'clients'
  return (
    <>
      <PageHeader crumbs={[{ label: 'Master data', to: '/master' }]} icon={<FileUp className="size-6" />} title="Import data" />
      <DataImport kind={kind} onKind={(k) => setParams({ kind: k }, { replace: true })} />
      <p className="mt-4 text-sm text-muted">Looking for plan import? Open the project in the <Link to="/projects" className="font-semibold text-accent-text hover:underline">project list</Link>, then click Import plan.</p>
    </>
  )
}
