import { useState } from 'react'
import { newId } from '@/lib/id'
import type { CabinetSpec } from '@/domain/cabinet'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Input } from '../../ui/Field'
import { useStudio } from './useStudio'

/** Keeps the current parameters as a new custom piece in the catalog. */
export function SaveTemplate({ name, spec, disabled = false }: { name: string; spec: CabinetSpec; disabled?: boolean }) {
  const { catalog } = useServices()
  const { updateCatalog } = useStudio()
  const act = useAction()
  const [draft, setDraft] = useState<string | null>(null)
  if (draft === null) return <Button className="w-full" disabled={disabled} onClick={() => setDraft(`${name} ${spec.width}`)}>Save to catalog</Button>
  return (
    <div className="space-y-2 rounded-2xl bg-raised p-3">
      <Input aria-label="Custom furniture name" value={draft} onChange={(e) => setDraft(e.target.value)} />
      <div className="flex gap-2">
        <Button size="sm" variant="ink" singleFlight disabled={disabled} onClick={async () => {
          if (await act(() => updateCatalog(() => catalog.saveCabinet({ id: newId('tpl'), name: draft, spec })), `${draft} added to the catalog`)) setDraft(null)
        }}>Save</Button>
        <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
      </div>
    </div>
  )
}
