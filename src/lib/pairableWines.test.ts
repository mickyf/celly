import { describe, it, expect } from 'vitest'
import type { Tables } from '../types/database'
import { selectPairableWines, toPairingWines } from './pairableWines'

const wine = (id: string, wine_type: string | null, over: Partial<Tables<'wines'>> = {}) =>
  ({
    id,
    name: id,
    wine_type,
    quantity: 1,
    vintage: 2020,
    grapes: [],
    price: null,
    winery_id: null,
    drink_window_start: 2023,
    drink_window_end: 2029,
    food_pairings: null,
    ...over,
  }) as Tables<'wines'>
const ids = (wines: { id: string }[]) => wines.map((w) => w.id)

describe('selectPairableWines', () => {
  const cellar = [wine('red', 'red'), wine('white', 'white'), wine('port', 'port'), wine('untyped', null)]

  it('offers every type, including untyped wines, when nothing is selected', () => {
    expect(ids(selectPairableWines(cellar, []))).toEqual(['red', 'white', 'port', 'untyped'])
  })

  it('keeps only the selected types and drops untyped wines', () => {
    expect(ids(selectPairableWines(cellar, ['red', 'port']))).toEqual(['red', 'port'])
  })

  it('returns nothing when no wine has a selected type', () => {
    expect(selectPairableWines(cellar, ['sparkling'])).toEqual([])
  })

  it('never offers drunken wines', () => {
    expect(selectPairableWines([wine('gone', 'red', { quantity: 0 })], ['red'])).toEqual([])
  })

  it('keeps wines outside their drinking window, so Claude can weigh them', () => {
    const wines = [wine('ready', 'red'), wine('young', 'red', { drink_window_start: 2090, drink_window_end: 2099 })]
    expect(ids(selectPairableWines(wines, []))).toEqual(['ready', 'young'])
  })
})

describe('toPairingWines', () => {
  const wineries = [{ id: 'g1', name: 'Testgut', country_code: 'CH' }]

  it('adds type, winery, window and pairings', () => {
    const [result] = toPairingWines(
      [wine('w1', 'red', { winery_id: 'g1', food_pairings: 'Wild' })],
      wineries,
      [],
    )
    expect(result).toMatchObject({
      wineType: 'red',
      winery: { name: 'Testgut', countryCode: 'CH' },
      drinkWindowStart: 2023,
      drinkWindowEnd: 2029,
      foodPairings: 'Wild',
      tastingNotes: [],
    })
  })

  it('attaches only the wine\'s own notes, at most three and shortened', () => {
    const note = (wine_id: string, rating: number, notes: string | null = null) => ({ wine_id, rating, notes })
    const [result] = toPairingWines([wine('w1', 'red')], wineries, [
      note('w1', 5, 'x'.repeat(500)),
      note('other', 1),
      note('w1', 4),
      note('w1', 3),
      note('w1', 2),
    ])
    expect(result.tastingNotes.map((n) => n.rating)).toEqual([5, 4, 3])
    expect(result.tastingNotes[0].notes).toHaveLength(300)
  })
})
