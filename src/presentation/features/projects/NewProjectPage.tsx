import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { dayOf } from '@/lib/day'
import { newId } from '@/lib/id'
import { rupiah } from '@/lib/format'
import type { PlanImage } from '@/domain/design'
import { draftContract } from '@/domain/finance'
import { DISCIPLINE, disciplineOf, type Brief, type Project } from '@/domain/project'
import { useIsOwner } from '../../hooks/useAccount'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { Wordmark } from '../../ui/BrandMark'
import { SetupFrame } from '../../ui/SetupFrame'
import { CardSkeleton, ErrorState } from '../../ui/States'
import { StepShell } from '../../ui/StepShell'
import { WizardProgress } from '../../ui/wizardProgress'
import { HelpButton } from '../guide/HelpButton'
import { BudgetField, ClientFields, DisciplineField, NeedsFields } from './BriefFields'
import { TeamPicker } from './TeamPicker'
import { PlanDrop } from './PlanDrop'
import { PlanPreview } from './PlanPreview'

const STEPS = [
  { key: 'work', label: 'Project type', hint: 'Interior to electrical' },
  { key: 'client', label: 'Client', hint: 'Name and location' },
  { key: 'needs', label: 'Needs', hint: 'Rooms and style' },
  { key: 'budget', label: 'Budget', hint: 'Target from the client' },
  { key: 'plan', label: 'Floor plan', hint: 'PDF, DXF, GLB, photo' },
  { key: 'team', label: 'Team', hint: 'Who does the work' },
] as const

const need = (ok: unknown, message: string) => {
  if (!ok) throw new Error(message)
}

/** Starts the brief on the first property type and style of the studio's own lists. */
export function NewProjectPage() {
  const { lists } = useServices()
  const { data, error, reload } = useResource('first-choices', async () => {
    const { propertyTypes, styles } = await lists.all()
    return { type: propertyTypes[0]!.name, style: styles[0]!.name }
  })
  if (error) return <div className="p-6"><ErrorState error={error} onRetry={reload} /></div>
  return data ? <Wizard first={data} /> : <div className="p-6"><CardSkeleton lines={5} /></div>
}

function Wizard({ first }: { first: Pick<Brief, 'type' | 'style'> }) {
  const { projects, finance } = useServices()
  const navigate = useNavigate()
  const owner = useIsOwner()
  const [step, setStep] = useState(1)
  const [reached, setReached] = useState(1)
  const [saved, setSaved] = useState(false)
  const [plan, setPlan] = useState<PlanImage | null>(null)
  const [team, setTeam] = useState<string[]>([])
  const [withContract, setWithContract] = useState(owner)
  /** Kept when a later save fails, so trying again does not create a second project. */
  const created = useRef<Project | null>(null)
  const [brief, setBrief] = useState<Brief>({ name: '', client: '', location: '', discipline: 'interior', ...first, needs: '', targetBudget: 0 })
  const change = (patch: Partial<Brief>) => setBrief((b) => ({ ...b, ...patch }))
  const progress = useMemo(() => ({ step, total: STEPS.length }), [step])

  const go = (n: number) => {
    setStep(n)
    setReached((r) => Math.max(r, n))
  }
  const back = step > 1 ? () => setStep(step - 1) : undefined

  async function create() {
    const project = (created.current ??= await projects.create(brief, plan))
    if (team.length) await projects.updateTeam(project.id, team)
    if (withContract) await finance.saveContract({ ...draftContract(project, dayOf(project.createdAt), () => newId('ktr')), value: brief.targetBudget, status: 'draft' })
    setSaved(true)
    await navigate(`/projects/${project.id}/studio`, { replace: true })
  }

  const panel = {
    1: (
      <StepShell key="1" title="Choose the type of work" description="The studio opens with the matching tools. You can add contracts for other work to the same project." back={back} onNext={async () => go(2)}>
        <DisciplineField brief={brief} onChange={change} />
      </StepShell>
    ),
    2: (
      <StepShell key="2" title="Name the client" description="This name appears on quotations, invoices and the client portal." back={back} onNext={async () => {
        need(brief.name.trim(), 'Enter the project name.')
        need(brief.client.trim(), 'Enter the client name.')
        go(3)
      }}>
        <ClientFields brief={brief} onChange={change} />
      </StepShell>
    ),
    3: (
      <StepShell key="3" title="List the needs" description="Write down what the client asked for. Designers read it again on the project page." back={back} onNext={async () => go(4)}>
        <NeedsFields brief={brief} onChange={change} />
      </StepShell>
    ),
    4: (
      <StepShell key="4" title="Set the budget" description="The studio tells you as soon as the design goes over this number." back={back} onNext={async () => {
        need(brief.targetBudget > 0, 'Enter a target budget above zero.')
        go(5)
      }}>
        <BudgetField brief={brief} onChange={change} />
      </StepShell>
    ),
    5: (
      <StepShell key="5" title="Import floor plan" description="You can skip this. Import a plan later from the project page, or draw one from scratch in the studio." back={back} nextLabel={plan ? undefined : 'Continue without a plan'} onNext={async () => go(6)}>
        {plan ? <PlanPreview plan={plan} onReplace={() => setPlan(null)} /> : <PlanDrop onPlan={setPlan} />}
      </StepShell>
    ),
    6: (
      <StepShell key="6" title={owner ? 'Team and contract' : 'Who does the work'} description="You can change this later on the project page." back={back} pending={saved} nextLabel="Create project and open studio" onNext={create}>
        <div className="space-y-5">
          <TeamPicker discipline={disciplineOf(brief)} team={team} onChange={setTeam} />
          {owner && <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-raised p-4">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-accent" checked={withContract} onChange={(e) => setWithContract(e.target.checked)} />
            <span><span className="block text-sm font-semibold">Prepare a draft contract</span><span className="block text-xs text-muted">{DISCIPLINE[disciplineOf(brief)]}, {rupiah(brief.targetBudget)}, four milestones and payment terms of 30, 40, 25 and 5%. Activate it once the client signs.</span></span>
          </label>}
        </div>
      </StepShell>
    ),
  }[step]

  return (
    <div className="min-h-dvh bg-canvas canvas-glow p-3 md:grid md:place-items-center md:p-6">
      <WizardProgress.Provider value={progress}>
        <SetupFrame
          className="w-full max-w-5xl"
          title={<Wordmark className="mb-1 h-5" />}
          subtitle="New project"
          intro={brief.targetBudget > 0 ? `${brief.name}, target ${rupiah(brief.targetBudget)}.` : 'This brief sets the design and the estimate.'}
          footnote="Project data stays in this browser only."
          steps={STEPS}
          step={step}
          done={reached - 1}
          onSelect={setStep}
          canSelect={(n) => n <= reached}
          action={<div className="flex items-center gap-2"><HelpButton size="icon" /><Button size="sm" variant="onInk" onClick={() => navigate(-1)}>Cancel</Button></div>}
        >
          {panel}
        </SetupFrame>
      </WizardProgress.Provider>
    </div>
  )
}
