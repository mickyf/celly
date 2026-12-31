import { expect, it } from 'vitest'
import { knownRegions, usualRegion } from './regions'

const wines = [
  { region: 'Umbrien', winery_id: 'a' },
  { region: 'Toskana', winery_id: 'a' },
  { region: 'Toskana', winery_id: 'a' },
  { region: null, winery_id: 'a' },
  { region: 'Wallis', winery_id: 'b' },
  { region: null, winery_id: 'c' },
]

it('lists every region once, sorted', () => {
  expect(knownRegions(wines)).toEqual(['Toskana', 'Umbrien', 'Wallis'])
})

it('suggests the region most wines of a winery have', () => {
  expect(usualRegion(wines, 'a')).toBe('Toskana')
  expect(usualRegion(wines, 'c')).toBeNull()
  expect(usualRegion(wines, null)).toBeNull()
})
