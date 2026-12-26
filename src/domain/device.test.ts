import { describe, expect, it } from 'vitest'
import { rateDevice, stepDown, type DeviceFacts } from './device'

const fast: DeviceFacts = { gpu: 'Apple M3', cores: 8, memoryGb: 8, testMs: 3 }

describe('rateDevice', () => {
  it.each([
    [{}, 'high'],
    [{ memoryGb: null }, 'high'],
    [{ testMs: 25 }, 'standard'],
    [{ cores: 4 }, 'standard'],
    [{ memoryGb: 4 }, 'standard'],
    [{ testMs: 90 }, 'light'],
    [{ memoryGb: 2 }, 'light'],
    [{ testMs: null }, 'light'],
    [{ gpu: 'Google SwiftShader' }, 'light'],
  ] satisfies [Partial<DeviceFacts>, string][])('rates %o as %s', (change, tier) => {
    expect(rateDevice({ ...fast, ...change }).tier).toBe(tier)
  })

  it('steps down until the lightest tier', () => {
    const next = stepDown({ tier: 'high', reason: '' }, 14.6)!
    expect(next).toMatchObject({ tier: 'standard', reason: expect.stringContaining('15 frames') })
    expect(stepDown({ tier: 'light', reason: '' }, 10)).toBeNull()
  })
})
