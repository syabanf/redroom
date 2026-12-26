import { useState } from 'react'
import { rupiah } from '@/lib/format'
import { openOf, type Invoice } from '@/domain/finance'
import { useAction } from '../../hooks/useAction'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Input, Select } from '../../ui/Field'
import { Labeled, MoneyField } from '../../ui/Labeled'
import { useListNames } from '../master/useListNames'

export function PaymentForm({ invoice, today, onClose, onSaved }: { invoice: Invoice; today: string; onClose: () => void; onSaved: () => void }) {
  const { finance } = useServices()
  const act = useAction()
  const [draft, setDraft] = useState({ amount: openOf(invoice), date: today, method: '', note: invoice.claim?.note ?? '' })
  const methods = useListNames('paymentMethods')
  const method = draft.method || (methods[0] ?? '')
  return (
    <Dialog title={`Record payment of ${invoice.number}`} description={`${rupiah(openOf(invoice))} left to pay.`} onClose={onClose}>
      <div className="space-y-4">
        <MoneyField label="Amount received" value={draft.amount} onChange={(amount) => setDraft({ ...draft, amount })} />
        <div className="grid grid-cols-2 gap-3">
          <Labeled label="Date"><Input type="date" max={today} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></Labeled>
          <Labeled label="Payment method"><Select className="w-full" value={method} onChange={(e) => setDraft({ ...draft, method: e.target.value })} options={methods.map((value) => ({ value, label: value }))} /></Labeled>
        </div>
        <Labeled label="Notes"><Input value={draft.note} placeholder="Bank reference number" onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></Labeled>
        <Button variant="accent" singleFlight className="w-full" onClick={async () => {
          if (await act(() => finance.pay(invoice.id, { ...draft, method }), `${rupiah(draft.amount)} recorded`)) onSaved()
        }}>Save payment</Button>
      </div>
    </Dialog>
  )
}
