import type { System } from '@/domain/mepCatalog'

/** Drafting colours: blue cold, red hot, brown waste, as on MEP drawings. They read on both themes. */
export const SYSTEM_COLOR: Record<System, string> = { cold: '#2563eb', hot: '#dc2626', waste: '#92603a', light: '#d97706', power: '#c026d3', ac: '#0d9488', fire: '#e11d48' }
