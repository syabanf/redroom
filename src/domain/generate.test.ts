import { describe, expect, it } from 'vitest'
import { seedCatalog } from '@/infrastructure/local/catalogSeed'
import { cabinetProblem } from './cabinet'
import { CONTENTS, finishesFor, PIECE, proposeFurniture, STYLE_LOOK, type Contents, type Piece } from './generate'
import { LISTS } from './lists'

const catalog = seedCatalog()
const pieces = Object.keys(PIECE) as Piece[]
const contents = Object.keys(CONTENTS) as Contents[]

const STYLES = LISTS.styles.first

describe('furniture generator', () => {
  it('knows every style a brief can have, with finishes from the catalog', () => {
    expect(Object.keys(STYLE_LOOK).sort()).toEqual([...STYLES].sort())
    for (const style of STYLES) expect(finishesFor(style, catalog)).toHaveLength(STYLE_LOOK[style]!.finishes.length)
  })

  it('proposes three buildable pieces, each dearer than the last, for every answer and size', () => {
    for (const style of STYLES) for (const piece of pieces) for (const content of contents) for (const width of [300, 601, 1250, 6000]) for (const height of [300, 860, 3000]) {
      const proposals = proposeFurniture({ style, piece, contents: content, width, height, depth: 400, budget: 0 }, catalog)
      expect(proposals.map((p) => cabinetProblem(p.template.spec)), `${piece} ${content} ${width} × ${height}`).toEqual([null, null, null])
      const [low, mid, high] = proposals.map((p) => p.cost)
      expect(low! < mid! && mid! < high!).toBe(true)
    }
  })
})
