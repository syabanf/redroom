import { Info } from 'lucide-react'
import type { GuideBlock, GuideSection } from './content'

function Block({ block }: { block: GuideBlock }) {
  if (block.kind === 'note') return <p className="flex gap-2.5 rounded-2xl bg-info-soft p-3 text-sm text-info-text"><Info aria-hidden className="mt-0.5 size-4 shrink-0" />{block.text}</p>
  if (block.kind === 'facts') {
    return (
      <dl className="divide-y divide-line rounded-2xl bg-raised px-4">
        {block.items.map(([term, text]) => <div key={term} className="py-3 text-sm"><dt className="font-semibold">{term}</dt><dd className="mt-0.5 text-body">{text}</dd></div>)}
      </dl>
    )
  }
  return (
    <ol className="space-y-3">
      {block.items.map(([title, text], i) => (
        <li key={title} className="flex gap-3 text-sm">
          <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-white tabular">{i + 1}</span>
          <span className="min-w-0"><span className="block font-semibold">{title}</span><span className="mt-0.5 block text-body">{text}</span></span>
        </li>
      ))}
    </ol>
  )
}

export const GuideBody = ({ section }: { section: GuideSection }) => <div className="space-y-4">{section.blocks.map((block, i) => <Block key={i} block={block} />)}</div>
