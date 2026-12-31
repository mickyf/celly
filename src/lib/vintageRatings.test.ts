import { expect, it } from 'vitest'
import { fromGuide, fromOwn, mergeRatings, ratingFor, type VintageRating } from './vintageRatings'

const entry = (vintage: number, rating: VintageRating['rating'], note: string): VintageRating => ({
  region: 'Wallis',
  vintage,
  rating,
  red: null,
  white: null,
  note,
  sources: [],
  preliminary: false,
  checkedAt: '',
})

it('prefers the guide, but fills its gaps with what the user looked up', () => {
  const guide = [entry(2020, 'average', 'guide'), entry(2021, null, 'guide'), entry(2022, null, 'guide')]
  const own = [
    entry(2020, 'good', 'own'),
    entry(2021, 'good', 'own'),
    entry(2022, null, 'own'),
    entry(2023, 'difficult', 'own'),
  ]
  expect(
    mergeRatings(guide, own)
      .sort((a, b) => a.vintage - b.vintage)
      .map(({ vintage, rating, note }) => [vintage, rating, note]),
  ).toEqual([
    [2020, 'average', 'guide'],
    [2021, 'good', 'own'],
    [2022, null, 'own'],
    [2023, 'difficult', 'own'],
  ])
})

it('keeps only sources that are safe to link', () => {
  const row = {
    region: 'Wallis',
    vintage: 2020,
    rating: 'good',
    rating_red: null,
    rating_white: null,
    note: '',
    checked_at: '',
  }
  const sources = [{ url: 'https://a.ch', title: 'A' }, { url: 'javascript:alert(1)' }, { url: 'https://b.ch' }, null]
  expect(fromGuide({ ...row, sources, preliminary: true }).sources).toEqual([
    { url: 'https://a.ch', title: 'A' },
    { url: 'https://b.ch', title: '' },
  ])
  expect(fromOwn({ ...row, source_url: null, source_title: null }).sources).toEqual([])
  expect(fromOwn({ ...row, rating: 'x', source_url: 'https://a.ch', source_title: 'A' })).toMatchObject({
    rating: null,
    sources: [{ url: 'https://a.ch', title: 'A' }],
  })
})

it('rates by the colour of the wine where the sources do', () => {
  const both = { rating: 'average', red: 'difficult', white: 'good' } as const
  expect(['red', 'white', 'rose', 'sparkling', null].map((type) => ratingFor(both, type))).toEqual([
    'difficult',
    'good',
    'average',
    'average',
    'average',
  ])
  expect(ratingFor({ ...both, white: null }, 'white')).toBe('average')
})
