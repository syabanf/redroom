import { useId } from 'react'
import { MASTER, type MasterKind } from '@/domain/master'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Input } from '../../ui/Field'
import { Labeled } from '../../ui/Labeled'

/** Suggests names from master data. A new name joins the list when the form is saved. */
export function NameInput({ kind, value, onChange, label = MASTER[kind].label, placeholder }: { kind: MasterKind; value: string; onChange: (name: string) => void; label?: string; placeholder?: string }) {
  const { master } = useServices()
  const { data } = useResource(`names-${kind}`, () => master.names(kind))
  const id = useId()
  return (
    <Labeled label={label}>
      <Input list={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      <datalist id={id}>{data?.map((name) => <option key={name} value={name} />)}</datalist>
    </Labeled>
  )
}
