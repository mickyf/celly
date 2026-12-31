import { describe, expect, it } from 'vitest'
import { requestsFromRows, toBuyingData, toFeedback, toWishList, withNumbers, type BuyingWish } from './buyingIdeas'

const ANY_WINE = { wineTypes: [], priceLevels: [] }

const wine = (id: string, quantity: number, wine_type: string | null = 'red') => ({
  id,
  name: `Wine ${id}`,
  vintage: 2020,
  wine_type,
  grapes: ['Merlot'],
  quantity,
  winery_id: 'y',
  price: id === 'b' ? 18.5 : null,
  region: id === 'b' ? 'Wallis' : null,
})

describe('toBuyingData', () => {
  const { summaries, types } = toBuyingData({
    wines: [wine('a', 6), wine('b', 1), wine('c', 0), wine('old', 0), wine('d', 2, null)],
    wineries: [{ id: 'y', name: 'Gut', country_code: 'CH' }],
    withdrawals: [
      { wine_id: 'b', quantity: 1 },
      { wine_id: 'b', quantity: 2 },
      { wine_id: 'c', quantity: 1 },
    ],
    tastingNotes: [
      { wine_id: 'b', rating: 5 },
      { wine_id: 'b', rating: 2 },
    ],
  })

  it('counts consumption, uses the latest rating and puts the most drunk wine first', () => {
    expect(summaries.map((summary) => summary.wineId)).toEqual(['b', 'c', 'a', 'd'])
    expect(summaries[0].line).toBe(
      'Wine b 2020 (red, Merlot, Wallis, Gut, CH): 1 left, 3 drunk in the last 12 months, rated 5/5, CHF 18.5',
    )
    expect(summaries[2].line).toContain('6 left, 0 drunk in the last 12 months, not rated')
  })

  it('adds up the types', () => {
    expect(types).toEqual([
      'red: 7 left, 4 drunk in the last 12 months',
      'unknown type: 2 left, 0 drunk in the last 12 months',
    ])
  })
})

it('takes the numbers from the app and drops disliked wines', () => {
  const summary = (wineId: string, rating: number | null) => ({
    wineId,
    rating,
    left: 1,
    drunk: 2,
    type: 'red',
    price: 20,
    line: '',
  })
  const unsaved = { id: null, explanation: 'e', verdict: null, note: '' }
  const idea = (wine: string, wineIndex: number | null) => ({ wine, explanation: 'e', wineIndex })
  expect(
    withNumbers(
      [idea('Good', 0), idea('Bad', 1), idea('Style', null), idea('Gone', 7)],
      [summary('a', null), summary('b', 2)],
      ANY_WINE,
    ),
  ).toEqual([
    { ...unsaved, wine: 'Good', known: { wineId: 'a', left: 1, drunk: 2, rating: null } },
    { ...unsaved, wine: 'Style', known: null },
    { ...unsaved, wine: 'Gone', known: null },
  ])
})

it('drops a known wine that misses the wish, but keeps wines without the fact', () => {
  const summary = (type: string | null, price: number | null) => [
    { wineId: 'a', rating: null, left: 0, drunk: 9, type, price, line: '' },
  ]
  const kept = (summaries: ReturnType<typeof summary>, wish: Partial<BuyingWish>) =>
    withNumbers([{ wine: 'A', explanation: '', wineIndex: 0 }], summaries, { ...ANY_WINE, ...wish }).length
  // The cheap everyday wine is what the user explicitly doesn't want again.
  expect(kept(summary('red', 12), { priceLevels: ['elevated'] })).toBe(0)
  expect(kept(summary('red', 30.5), { priceLevels: ['elevated'] })).toBe(1)
  expect(kept(summary('red', 12), { wineTypes: ['white'] })).toBe(0)
  expect(kept(summary(null, null), { wineTypes: ['white'], priceLevels: ['special'] })).toBe(1)
})

describe('stored ideas', () => {
  const row = (id: string, request_id: string, values: object = {}) => ({
    id,
    request_id,
    position: 0,
    mode: 'refill',
    wine_types: ['red', 'beer'],
    price_levels: ['special', 'luxury'],
    wine: `Wine ${id}`,
    explanation: 'e',
    known: null,
    verdict: null,
    note: '',
    created_at: '2026-12-31T10:00:00Z',
    ...values,
  })
  const requests = requestsFromRows([
    row('a', 'r2', { verdict: 'interested' }),
    row('b', 'r2', { verdict: 'rejected', note: 'too sweet' }),
    row('c', 'r1', { verdict: 'done', mode: 'discover' }),
    row('d', 'r1', { verdict: 'nonsense' }),
    row('e', 'r1', { wine: 'Wine d' }),
  ])

  it('are grouped by request, without unknown values', () => {
    expect(requests.map(({ id, mode, ideas }) => [id, mode, ideas.map((idea) => idea.id)])).toEqual([
      ['r2', 'refill', ['a', 'b']],
      ['r1', 'discover', ['c', 'd', 'e']],
    ])
    expect(requests[0].wish).toEqual({ wineTypes: ['red'], priceLevels: ['special'] })
    expect(requests[1].ideas[1].verdict).toBeNull()
  })

  it('are on the wish list until they are done', () => {
    expect(toWishList(requests).map((idea) => idea.id)).toEqual(['a'])
  })

  it('tell Claude what was liked, rejected and already suggested', () => {
    expect(toFeedback(requests)).toEqual({
      interested: ['Wine a', 'Wine c'],
      rejected: ['Wine b: too sweet'],
      avoid: ['Wine d'],
    })
  })

  it('do not rule out more and more wines', () => {
    const many = Array.from({ length: 50 }, (_, i) => row(`${i}`, 'r'))
    expect(toFeedback(requestsFromRows(many)).avoid).toHaveLength(12)
  })
})
