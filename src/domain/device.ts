export type Tier = 'light' | 'standard' | 'high'

export interface DeviceFacts {
  /** Name the browser gives the graphics chip, or null when it has none to offer. */
  gpu: string | null
  cores: number
  /** Rounded by browsers, and capped at 8 in older ones. Null in Safari and Firefox. */
  memoryGb: number | null
  /** Milliseconds the graphics chip takes for the test picture. Null when it could not run. */
  testMs: number | null
}

export interface Rating {
  tier: Tier
  reason: string
}

export const TIERS: readonly Tier[] = ['light', 'standard', 'high']
export const TIER_LABEL: Record<Tier, string> = { light: 'Light', standard: 'Standard', high: 'High' }
export const TIER_NOTE: Record<Tier, string> = {
  light: 'No shadows and a lower resolution, so older laptops stay smooth.',
  standard: 'Shadows on, medium resolution. Suits an office laptop.',
  high: 'Sharp shadows, full resolution and every lamp lit.',
}

/** A chip that needs longer than this for the test picture gets the lower tier. */
const LIMIT_MS = { high: 14, standard: 45 }
const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i

/** Decides how much 3D detail a computer can carry. The slowest part sets the tier. */
export function rateDevice({ gpu, cores, memoryGb, testMs }: DeviceFacts): Rating {
  if (testMs === null) return { tier: 'light', reason: 'This browser gives no access to the graphics card.' }
  if (gpu && SOFTWARE.test(gpu)) return { tier: 'light', reason: 'Graphics acceleration is off, so the processor draws the 3D. Turn it on in the browser settings.' }
  if (testMs > LIMIT_MS.standard) return { tier: 'light', reason: 'The graphics card took long to draw the test picture.' }
  if (memoryGb !== null && memoryGb < 4) return { tier: 'light', reason: `Memory is ${memoryGb} GB, below 4 GB.` }
  if (testMs > LIMIT_MS.high) return { tier: 'standard', reason: 'The graphics card has medium speed.' }
  if (cores <= 4) return { tier: 'standard', reason: `The processor has ${cores} cores.` }
  if (memoryGb !== null && memoryGb < 8) return { tier: 'standard', reason: `Memory is ${memoryGb} GB.` }
  return { tier: 'high', reason: 'The graphics card and processor are fast enough.' }
}

/** One step down for a computer that stutters in real use, or null at the bottom. */
export function stepDown({ tier }: Rating, fps: number): Rating | null {
  const lower = TIERS[TIERS.indexOf(tier) - 1]
  return lower ? { tier: lower, reason: `Lowered automatically, Walk mode ran at only ${Math.round(fps)} frames per second.` } : null
}
