/** Chapters of the guide. The menu lists them, so they live apart from the long text. `needs` hides a chapter from who can't open that page. */
export const GUIDE_GROUPS = [
  { id: 'start', label: 'Getting started' },
  { id: 'projects', label: 'Projects' },
  { id: 'design', label: 'Studio and 3D' },
  { id: 'documents', label: 'Estimate and drawings' },
  { id: 'clients', label: 'Clients and approval' },
  { id: 'money', label: 'Finance', needs: '/finance' },
  { id: 'data', label: 'Catalog and master data' },
  { id: 'setup', label: 'Settings', needs: '/settings' },
] as const satisfies readonly { id: string; label: string; needs?: string }[]

export type GuideGroup = (typeof GUIDE_GROUPS)[number]['id']
