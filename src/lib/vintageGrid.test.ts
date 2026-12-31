import { describe, expect, it } from 'vitest'
import { countByRating, groupByCountry, toVintageGrid } from './vintageGrid'

const wine = (
  region: string | null,
  vintage: number | null,
  quantity: number,
  wine_type: string | null = null,
) => ({
  region,
  vintage,
  quantity,
  wine_type,
  winery_id: 'y',
})
const wines = [
  wine('Wallis', 2024, 2),
  wine('Wallis', 2024, 1),
  wine('Wallis', 2020, 4),
  wine('Bordeaux', 2002, 1),
  wine('Bordeaux', 2010, 1),
  wine('Zürich', 2025, 20),
  wine('Zürich', 2023, 0),
  wine(null, 2024, 3),
  wine('Burgenland', null, 1),
]
const rate = (region: string, vintage: number, rating: 'good' | 'average' | 'difficult' | null) => ({
  region,
  vintage,
  rating,
  red: null,
  white: null,
})
const ratings = [
  rate('Wallis', 2024, 'average'),
  rate('Wallis', 2022, 'good'),
  rate('Wallis', 2020, null),
  rate('Bordeaux', 2002, 'difficult'),
  rate('Bordeaux', 2010, 'good'),
  rate('Zürich', 2023, null),
]

it('counts bottles by rating; no region, vintage or rating is unknown', () => {
  expect(countByRating(wines, ratings)).toEqual({ excellent: 0, good: 1, average: 3, difficult: 1, unknown: 28 })
})

describe('toVintageGrid', () => {
  const grid = toVintageGrid(wines, ratings)
  const cell = (region: string, year: number) =>
    grid.rows.find((row) => row.region === region)!.cells[grid.years.indexOf(year) + 1]

  it('ends with the newest vintage and sorts by bottles', () => {
    expect([grid.years[0], grid.years.at(-1)]).toEqual([2015, 2025])
    expect(grid.rows.map((row) => [row.region, row.bottles])).toEqual([
      ['Zürich', 20],
      ['Wallis', 7],
      ['Bordeaux', 2],
    ])
    expect(grid.left).toBe(4)
  })

  it('adds up wines, and shows ratings of years without bottles', () => {
    expect(cell('Wallis', 2024)).toEqual({ bottles: 3, rating: 'average', mixed: false, vintages: [2024], wineType: null })
    expect(cell('Wallis', 2022)).toEqual({ bottles: 0, rating: 'good', mixed: false, vintages: [2022], wineType: null })
    expect(cell('Wallis', 2020)).toEqual({ bottles: 4, rating: null, mixed: false, vintages: [2020], wineType: null })
    expect(cell('Zürich', 2023)).toEqual({ bottles: 0, rating: null, mixed: false, vintages: [2023], wineType: null })
  })

  it('puts older vintages together without picking one of different ratings', () => {
    expect(grid.hasOlder).toBe(true)
    expect(grid.rows[2].cells[0]).toEqual({ bottles: 2, rating: null, mixed: true, vintages: [2002, 2010], wineType: null })
    expect(grid.rows[0].cells[0]).toEqual({ bottles: 0, rating: null, mixed: false, vintages: [], wineType: null })
  })

  it('is empty without wines', () => {
    expect(toVintageGrid([], ratings)).toEqual({ years: [], hasOlder: false, rows: [], left: 0 })
  })
})

it('goes by the colour of the own wines, and by the region if they are mixed', () => {
  const split = [{ region: 'Burgund', vintage: 2024, rating: 'average', red: 'difficult', white: 'good' } as const]
  const white = wine('Burgund', 2024, 6, 'white')
  const red = wine('Burgund', 2024, 1, 'red')
  const newest = (wines: (typeof white)[]) => toVintageGrid(wines, split).rows[0].cells.at(-1)
  expect(newest([white])).toMatchObject({ rating: 'good', wineType: 'white' })
  expect(newest([white, red])).toMatchObject({ rating: 'average', wineType: null })
  expect(countByRating([white, red], split)).toEqual({ excellent: 0, good: 6, average: 0, difficult: 1, unknown: 0 })
})

it('groups by country, going by where most bottles of a region come from', () => {
  const from = (winery_id: string | null, region: string, quantity: number) => ({
    ...wine(region, 2024, quantity),
    winery_id,
  })
  const { rows } = toVintageGrid(
    [from('it', 'Südtirol', 5), from('ch', 'Südtirol', 1), from('ch', 'Wallis', 4), from('ch', 'Zürich', 3), from(null, 'Rioja', 1)],
    [],
    [
      { id: 'it', country_code: 'IT' },
      { id: 'ch', country_code: 'CH' },
    ],
  )
  expect(groupByCountry(rows).map((group) => [group.country, group.bottles, group.rows.map((row) => row.region)])).toEqual([
    ['CH', 7, ['Wallis', 'Zürich']],
    ['IT', 6, ['Südtirol']],
    [null, 1, ['Rioja']],
  ])
})
