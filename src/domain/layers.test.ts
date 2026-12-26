import { describe, expect, it } from 'vitest'
import { LAYER_GROUPS, LAYER_IDS, onlyLayers, withLayers } from './layers'

describe('layers', () => {
  it('puts every layer in exactly one group', () => {
    expect(LAYER_GROUPS.flatMap((g) => g.layers).toSorted()).toEqual(LAYER_IDS.toSorted())
  })

  it('hides and shows without repeating a layer', () => {
    const hidden = withLayers(['cold'], ['cold', 'hot'], false)
    expect(hidden).toEqual(['cold', 'hot'])
    expect(withLayers(hidden, ['cold'], true)).toEqual(['hot'])
  })

  it('keeps walls and openings around a single group', () => {
    const hidden = onlyLayers(['light', 'power'])
    expect(hidden).not.toContain('walls')
    expect(hidden).not.toContain('power')
    expect(hidden).toContain('cold')
    expect(hidden).toContain('items')
  })
})
