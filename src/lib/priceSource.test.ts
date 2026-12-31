import { describe, expect, it } from 'vitest'
import { getSourceHost, parsePriceSource } from './priceSource'

const source = {
  url: 'https://www.shop.ch/wein',
  title: 'Shop',
  note: '',
  originalPrice: 20,
  originalCurrency: 'CHF',
  verified: true,
  searchedAt: '2026-12-31T10:00:00.000Z',
}

describe('parsePriceSource', () => {
  it('reads a stored source', () => {
    expect(parsePriceSource(source)).toEqual(source)
  })

  it.each([null, undefined, 'x', [], {}, { ...source, url: 'javascript:alert(1)' }, { ...source, originalPrice: '20' }])(
    'rejects %j',
    (value) => {
      expect(parsePriceSource(value)).toBeNull()
    },
  )
})

it('shortens the address to its host', () => {
  expect(getSourceHost(source.url)).toBe('shop.ch')
})
