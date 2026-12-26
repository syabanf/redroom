import { useState } from 'react'
import { Settings } from 'lucide-react'
import type { CompanySettings } from '@/domain/project'
import { useAction } from '../../hooks/useAction'
import { useHashScroll } from '../../hooks/useHashScroll'
import { useNavPosition } from '../../hooks/useNavPosition'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { QualityPicker } from '../../three/QualityPicker'
import { Card, CardHeader } from '../../ui/Card'
import { Dialog } from '../../ui/Dialog'
import { Input } from '../../ui/Field'
import { Labeled, NumberField } from '../../ui/Labeled'
import { PageHeader } from '../../ui/PageHeader'
import { CardSkeleton, ErrorState } from '../../ui/States'
import { Tabs } from '../../ui/Tabs'
import { NameInput } from '../master/NameInput'

function CompanyForm({ initial }: { initial: CompanySettings }) {
  const { settings } = useServices()
  const act = useAction()
  const [draft, setDraft] = useState(initial)
  const set = (patch: Partial<CompanySettings>) => setDraft((d) => ({ ...d, ...patch }))
  const { rates } = draft
  return (
    <Card>
      <CardHeader title="Company and pricing" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Labeled label="Company name"><Input value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Labeled>
        <NameInput kind="employees" label="Designer" value={draft.designer} onChange={(designer) => set({ designer })} />
        <Labeled label="Address on quotations"><Input value={draft.address} onChange={(e) => set({ address: e.target.value })} /></Labeled>
        <Labeled label="Phone"><Input value={draft.phone} onChange={(e) => set({ phone: e.target.value })} /></Labeled>
        <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-4">
          <NumberField label="Overhead" unit="%" value={rates.overhead * 100} onCommit={(v) => set({ rates: { ...rates, overhead: v / 100 } })} />
          <NumberField label="Margin" unit="%" value={rates.margin * 100} onCommit={(v) => set({ rates: { ...rates, margin: v / 100 } })} />
          <NumberField label="VAT" unit="%" value={rates.tax * 100} onCommit={(v) => set({ rates: { ...rates, tax: v / 100 } })} />
          <NumberField label="Valid for" unit="days" min={1} max={365} value={draft.validDays} onCommit={(validDays) => set({ validDays })} />
        </div>
      </div>
      <p className="mt-3 mb-5 text-xs text-muted">New projects use these percentages. Set existing projects on their own estimate page.</p>
      <Button variant="accent" singleFlight onClick={() => act(() => settings.save(draft), 'Settings saved')}>Save settings</Button>
    </Card>
  )
}

export function SettingsPage() {
  const { settings, reset } = useServices()
  const act = useAction()
  const { data, error, reload } = useResource('settings', settings.get)
  const [position, setPosition] = useNavPosition()
  useHashScroll(data !== null)
  const [asking, setAsking] = useState(false)
  return (
    <div className="space-y-4">
      <PageHeader icon={<Settings className="size-6" />} title="Settings" />
      {error ? <ErrorState error={error} onRetry={reload} /> : data ? <CompanyForm initial={data} /> : <CardSkeleton lines={5} />}
      <div id="menu" className="hidden scroll-mt-2 md:block">
        <Card>
          <CardHeader title="Menu position" />
          <Tabs label="Menu position" value={position} onChange={setPosition} options={[{ value: 'side', label: 'Side' }, { value: 'top', label: 'Top' }]} />
        </Card>
      </div>
      <div id="quality" className="scroll-mt-2"><Card>
        <CardHeader title="3D quality on this laptop" />
        <QualityPicker />
      </Card></div>
      <div id="data" className="scroll-mt-2"><Card>
        <CardHeader title="Data in this browser" />
        <p className="max-w-prose text-sm text-body">Projects, the catalog and plans are stored in this browser. Redroom on another device does not show the same data, and clearing the browser data deletes it.</p>
        <Button variant="danger" className="mt-4" onClick={() => setAsking(true)}>Restore sample data</Button>
      </Card></div>
      {asking && (
        <Dialog title="Delete everything and start from the sample?" description="All your projects, revisions, catalog and plans will be deleted for good and replaced with four sample projects." onClose={() => setAsking(false)}>
          <Button variant="danger" singleFlight onClick={async () => {
            if (await act(reset)) location.assign('/')
          }}>Delete and restore the sample</Button>
        </Dialog>
      )}
    </div>
  )
}
