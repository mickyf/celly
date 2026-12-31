import { describe, it, expect } from 'vitest'
import { selectPairableWines } from './pairableWines'

const wine = (id: string, wine_type: string | null, over = {}) => ({
  id,
  wine_type,
  quantity: 1,
  drink_window_start: 2020,
  drink_window_end: 2030,
  ...over,
})
const ids = (wines: { id: string }[]) => wines.map((w) => w.id)

describe('selectPairableWines', () => {
  const cellar = [wine('red', 'red'), wine('white', 'white'), wine('port', 'port'), wine('untyped', null)]

  it('offers every type, including untyped wines, when nothing is selected', () => {
    expect(ids(selectPairableWines(cellar, [], 2026))).toEqual(['red', 'white', 'port', 'untyped'])
  })

  it('keeps only the selected types and drops untyped wines', () => {
    expect(ids(selectPairableWines(cellar, ['red', 'port'], 2026))).toEqual(['red', 'port'])
  })

  it('returns nothing when no wine has a selected type', () => {
    expect(selectPairableWines(cellar, ['sparkling'], 2026)).toEqual([])
  })

  it('never offers drunken wines', () => {
    expect(selectPairableWines([wine('gone', 'red', { quantity: 0 })], ['red'], 2026)).toEqual([])
  })

  it('prefers wines in their drinking window', () => {
    const wines = [wine('ready', 'red'), wine('young', 'red', { drink_window_start: 2030, drink_window_end: 2040 })]
    expect(ids(selectPairableWines(wines, [], 2026))).toEqual(['ready'])
  })

  it('applies the window fallback within the selected types', () => {
    const wines = [
      wine('ready-red', 'red'),
      wine('young-white', 'white', { drink_window_start: 2030, drink_window_end: 2040 }),
    ]
    expect(ids(selectPairableWines(wines, ['white'], 2026))).toEqual(['young-white'])
  })
})
