import { Box, DraftingCompass, Map as PlanIcon, ScissorsLineDashed, Table2, TriangleAlert, type LucideIcon } from 'lucide-react'
import { CATEGORIES, CATEGORY, type Category, type Level } from '@/domain/bim'
import { SECTION_LABEL, type SectionId } from '@/domain/section'
import type { BimLook } from '../../three/BimScene'

/** What a pane shows. The `id` goes into the URL. */
export type View = { id: string; label: string } & (
  | { kind: 'plan'; levelId: string }
  | { kind: 'model'; look: BimLook }
  | { kind: 'section'; section: SectionId }
  | { kind: 'schedule'; category: Category }
  | { kind: 'clash' }
)
interface ViewGroup {
  label: string
  icon: LucideIcon
  views: View[]
}

/** The project browser: every view this model can show. */
export function viewGroups(levels: readonly Level[]): ViewGroup[] {
  const sections = (ids: SectionId[]) => ids.map((section): View => ({ id: `cut-${section}`, label: SECTION_LABEL[section], kind: 'section', section }))
  return [
    { label: 'Floor plan', icon: PlanIcon, views: levels.map((l) => ({ id: `plan-${l.id}`, label: l.name, kind: 'plan', levelId: l.id })) },
    { label: '3D views', icon: Box, views: [{ id: '3d-colour', label: '3D coordination', kind: 'model', look: 'colour' }, { id: '3d-white', label: '3D architecture', kind: 'model', look: 'white' }, { id: '3d-services', label: '3D MEP', kind: 'model', look: 'services' }] },
    { label: 'Section', icon: ScissorsLineDashed, views: sections(['a', 'b']) },
    { label: 'Elevation', icon: DraftingCompass, views: sections(['front', 'back', 'left', 'right']) },
    { label: 'Schedule', icon: Table2, views: CATEGORIES.map((category) => ({ id: `list-${category}`, label: `${CATEGORY[category]} schedule`, kind: 'schedule', category })) },
    { label: 'Coordination', icon: TriangleAlert, views: [{ id: 'clash', label: 'Clash check', kind: 'clash' }] },
  ]
}
