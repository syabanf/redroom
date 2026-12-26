import type { BimElement, Category } from '@/domain/bim'
import { SYSTEM_COLOR } from './systemColor'

const DEFAULT: Record<Category, string> = { wall: '#e6e2db', door: '#a97f58', window: '#9cc3d5', slab: '#cfc9c0', ceiling: '#f6f4f0', space: '#bcd8e6', shape: '#e4ded5', furniture: '#c9a27a', fixture: '#e8ebef', pipe: '#8b95a5' }

/** The colour of an element in the BIM views and in the exported IFC. */
export const elementColor = (e: BimElement) => (e.category === 'pipe' ? SYSTEM_COLOR[e.system!] : (e.color ?? DEFAULT[e.category]))
