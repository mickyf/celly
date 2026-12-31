import { describe, expect, it } from 'vitest'
import { countNewRatings, parseTasteProfile, toTasteData } from './tasteProfile'

const rating = (ratedAt: string, fits = true, note = '') => ({ fits, note, ratedAt })

it('reads a stored profile and rejects anything else', () => {
  expect(parseTasteProfile({ text: 'Pinot', generatedAt: 'x' })).toEqual({ text: 'Pinot', generatedAt: 'x' })
  expect(parseTasteProfile({ text: 'Pinot' })).toEqual({ text: 'Pinot', generatedAt: null })
  for (const value of [null, undefined, 'x', [], {}, { text: '  ' }]) {
    expect(parseTasteProfile(value)).toBeNull()
  }
})

it('counts only ratings newer than the profile', () => {
  const pairings = [{ ratings: { a: rating('2026-12-01'), b: rating('2026-12-20') } }]
  const notes = [{ created_at: '2026-12-21' }, { created_at: null }]
  expect(countNewRatings(null, pairings, notes)).toBe(3)
  expect(countNewRatings({ text: 'x', generatedAt: null }, pairings, notes)).toBe(3)
  expect(countNewRatings({ text: 'x', generatedAt: '2026-12-10' }, pairings, notes)).toBe(2)
})

describe('toTasteData', () => {
  const wine = (id: string, name: string, quantity: number) => ({
    id,
    name,
    vintage: 2020,
    wine_type: 'red',
    grapes: ['Pinot Noir'],
    quantity,
    winery_id: 'w',
  })

  it('writes one line per wine, tasting and rated pairing', () => {
    const recommendation = {
      wineId: 'a',
      wineName: 'Alpberg',
      vintage: 2020,
      grapes: [],
      rank: 1,
      pairingScore: 90,
      explanation: '',
    }
    expect(
      toTasteData({
        wines: [wine('a', 'Alpberg', 0), wine('b', 'Blauer', 3)],
        wineries: [{ id: 'w', country_code: 'CH' }],
        withdrawals: [
          { wine_id: 'a', quantity: 1 },
          { wine_id: 'a', quantity: 2 },
          { wine_id: 'gone', quantity: 1 },
        ],
        tastingNotes: [{ wine_id: 'a', rating: 4, notes: 'fein' }],
        pairings: [
          {
            menu: 'Forelle',
            recommendations: [recommendation, { ...recommendation, wineId: 'b' }],
            ratings: { a: rating('x', false, 'zu schwer') },
          },
        ],
      }),
    ).toEqual({
      drunk: ['3x Alpberg 2020 (red, Pinot Noir, CH)'],
      cellar: ['3x Blauer 2020 (red, Pinot Noir, CH)'],
      tastings: ['4/5 Alpberg 2020 (red, Pinot Noir, CH): fein'],
      pairingRatings: ["doesn't fit: Alpberg 2020 (red, Pinot Noir, CH) with Forelle: zu schwer"],
    })
  })
})
