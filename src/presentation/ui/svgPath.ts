import type { Point } from '@/domain/geometry'

export const svgPath = (points: readonly Point[]) => `M${points.map((p) => `${p.x} ${p.y}`).join('L')}Z`
