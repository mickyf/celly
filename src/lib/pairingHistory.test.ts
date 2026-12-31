import { describe, expect, it } from 'vitest'
import type { Tables } from '../types/database'
import {
  findCachedPairing,
  PAIRING_CACHE_TTL_MS,
  pairingCacheKey,
  pairingFromRow,
  type PairingQuestion,
} from './pairingHistory'

const question: PairingQuestion = {
  menu: 'Grilled steak',
  wineIds: ['a', 'b'],
  wineTypes: ['red', 'port'],
  priceLevels: ['everyday', 'special'],
  bottles: 2,
  language: 'en',
}

const row: Omit<Tables<'pairings'>, 'user_id'> = {
  id: 'p1',
  menu: 'Grilled steak',
  wine_ids: ['b', 'a'],
  wine_types: ['port', 'red'],
  price_levels: ['special', 'everyday'],
  bottles: 2,
  language: 'en',
  recommendations: [],
  purchase_suggestions: [],
  ratings: {},
  created_at: '2026-12-31T10:00:00+00:00',
}

describe('pairingCacheKey', () => {
  it('ignores spacing, casing and order', () => {
    expect(
      pairingCacheKey({
        ...question,
        menu: '  grilled\tSTEAK\n',
        wineIds: ['b', 'a'],
        wineTypes: ['port', 'red'],
        priceLevels: ['special', 'everyday'],
      }),
    ).toBe(pairingCacheKey(question))
  })

  it.each<Partial<PairingQuestion>>([
    { menu: 'Fish' },
    { wineIds: ['a'] },
    { wineTypes: ['red'] },
    { priceLevels: ['special'] },
    { bottles: 1 },
    { language: 'de-CH' },
  ])('differs for %j', (change) => {
    expect(pairingCacheKey({ ...question, ...change })).not.toBe(pairingCacheKey(question))
  })
})

describe('findCachedPairing', () => {
  const asked = Date.parse(row.created_at)

  it('returns the same question only while it is fresh', () => {
    const history = [pairingFromRow(row)]
    expect(findCachedPairing(history, question, asked + PAIRING_CACHE_TTL_MS - 1)?.id).toBe('p1')
    expect(findCachedPairing(history, question, asked + PAIRING_CACHE_TTL_MS)).toBeNull()
    expect(findCachedPairing(history, { ...question, menu: 'Fish' }, asked)).toBeNull()
  })
})

describe('pairingFromRow', () => {
  it('drops unknown filters and malformed ratings', () => {
    const pairing = pairingFromRow({
      ...row,
      wine_types: ['red', 'orange'],
      price_levels: ['special', 'luxury'],
      ratings: { a: { fits: false, note: 'too heavy', ratedAt: 'x' }, b: { fits: 'yes' }, c: null },
    })
    expect(pairing.wineTypes).toEqual(['red'])
    expect(pairing.priceLevels).toEqual(['special'])
    expect(pairing.ratings).toEqual({ a: { fits: false, note: 'too heavy', ratedAt: 'x' } })
  })
})
