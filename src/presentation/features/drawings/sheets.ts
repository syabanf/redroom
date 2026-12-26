import type { MepGroup } from '@/domain/mepCatalog'

export type SheetKind = 'plan' | 'furniture' | MepGroup | 'render'
export const SHEETS: Record<SheetKind, { code: string; label: string }> = {
  plan: { code: 'AR-01', label: 'Plan and dimensions' },
  furniture: { code: 'IN-01', label: 'Furniture layout' },
  plumbing: { code: 'PL-01', label: 'Plumbing installation' },
  electrical: { code: 'EL-01', label: 'Electrical installation' },
  hvac: { code: 'AC-01', label: 'HVAC' },
  fire: { code: 'FF-01', label: 'Sprinkler' },
  render: { code: '3D-01', label: '3D perspective' },
}
