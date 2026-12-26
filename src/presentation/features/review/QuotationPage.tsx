import { Printer } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'
import { Button } from '../../ui/Button'
import { buttonStyles } from '../../ui/buttonStyles'
import { PageHeader } from '../../ui/PageHeader'
import { CardSkeleton, ErrorState } from '../../ui/States'
import { QuotationSheet } from './QuotationSheet'
import { useRevision } from './useRevision'

export function QuotationPage() {
  const { id = '', revisionId = '' } = useParams()
  const { settings } = useServices()
  const { data, error, reload } = useRevision(id, revisionId)
  const company = useResource('company', settings.get)
  if (error) return <ErrorState error={error} onRetry={reload} action={<Link className={buttonStyles({ size: 'sm' })} to={`/projects/${id}`}>Go to project</Link>} />
  if (!data || !company.data) return <CardSkeleton lines={8} />
  const { project, revision } = data
  return (
    <>
      <PageHeader crumbs={[{ label: 'Projects', to: '/projects' }, { label: project.name, to: `/projects/${id}` }]} kicker={`${project.code}, revision ${revision.number}`} title="Quotation" actions={<Button variant="accent" onClick={() => print()}><Printer aria-hidden className="size-4" />Print or save PDF</Button>} />
      <div data-motion="rise" className="print-sheet mx-auto max-w-4xl rounded-card bg-card p-6 shadow-card sm:p-10">
        <QuotationSheet project={project} revision={revision} company={company.data} />
      </div>
    </>
  )
}
