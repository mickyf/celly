import { describe, expect, it } from 'vitest'
import { describeCellar, wineRef, type CellarSources } from './cellar.ts'

const wine = (id: string, name: string, quantity: number, more = {}) => ({
  id, name, quantity, vintage: 2020, wine_type: 'red', grapes: ['Merlot'], region: 'Tessin', winery_id: null,
  price: null, bottle_size: '75cl', drink_window_start: null, drink_window_end: null, ...more,
})

const sources = (more: Partial<CellarSources> = {}): CellarSources => ({
  wines: [], wineries: [], tastingNotes: [], withdrawals: [], ideas: [], pairings: [], tasteProfile: null, ...more,
})

describe('describeCellar', () => {
  it('puts all facts of a wine on one line', () => {
    const text = describeCellar(sources({
      wines: [wine('aaaaaaaa-1', 'Sassi\nGrossi', 3, {
        winery_id: 'y', price: 45, bottle_size: '150cl', drink_window_start: 2025, drink_window_end: 2030,
      })],
      wineries: [{ id: 'y', name: 'Gialdi', country_code: 'CH' }],
      tastingNotes: [
        { wine_id: 'aaaaaaaa-1', rating: 5, notes: 'Great' },
        { wine_id: 'aaaaaaaa-1', rating: 2, notes: 'Too young' },
      ],
      withdrawals: [{ wine_id: 'aaaaaaaa-1', quantity: 1 }, { wine_id: 'aaaaaaaa-1', quantity: 2 }],
    }))
    expect(text).toContain(
      '- [aaaaaaaa] Sassi Grossi 2020; red; Merlot; Tessin; Gialdi CH; 3 in stock; 150cl; CHF 45; ' +
      'drink 2025-2030; 3 drunk in the last 12 months; rated 5/5; note: Great',
    )
  })

  it('keeps finished wines apart and leaves out those that say nothing', () => {
    const text = describeCellar(sources({
      wines: [wine('a', 'Full', 1), wine('b', 'Rated', 0), wine('c', 'Forgotten', 0)],
      tastingNotes: [{ wine_id: 'b', rating: 4, notes: null }],
    }))
    const [inStock, finished] = text.split('## Finished wines')
    expect(inStock).toContain('Full')
    expect(inStock).not.toContain('Rated')
    expect(finished).toContain('Rated')
    expect(text).not.toContain('Forgotten')
  })

  it('gives the same text whatever order the database returns, for the prompt cache', () => {
    const wines = [wine('a', 'Same', 1), wine('b', 'Same', 1), wine('c', 'Other', 1)]
    expect(describeCellar(sources({ wines }))).toBe(describeCellar(sources({ wines: [...wines].reverse() })))
  })

  it('lists only the rated wines of a pairing', () => {
    const text = describeCellar(sources({
      pairings: [{
        menu: 'Fondue',
        recommendations: [{ wineId: 'aaaaaaaa-1', wineName: 'Riserva 72' }, { wineId: 'b', wineName: 'Unrated' }],
        ratings: { 'aaaaaaaa-1': { fits: false, note: 'zu trocken' } },
      }],
    }))
    expect(text).toContain("- doesn't fit: [aaaaaaaa] Riserva 72 with Fondue: zu trocken")
    expect(text).not.toContain('Unrated')
  })

  it('separates the wish list from rejected ideas', () => {
    const text = describeCellar(sources({
      ideas: [{ wine: 'Savagnin', note: '', verdict: 'interested' }, { wine: 'Retsina', note: 'too odd', verdict: 'rejected' }],
    }))
    expect(text).toMatch(/Wish list\n- Savagnin\n/)
    expect(text).toMatch(/turned down\n- Retsina: too odd$/)
  })
})

it('shortens the id the way the app looks it up', () => {
  expect(wineRef('1a2b3c4d-0000-4000-8000-000000000000')).toBe('1a2b3c4d')
})
