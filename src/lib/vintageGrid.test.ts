import { describe, expect, it } from 'vitest'
import { countByRating, toVintageGrid } from './vintageGrid'

const wine = (region: string | null, vintage: number | null, quantity: number) => ({
  region,
  vintage,
  quantity,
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
const rate = (region: string, vintage: number, rating: string | null) => ({ region, vintage, rating })
const ratings = [
  rate('Wallis', 2024, 'average'),
  rate('Wallis', 2022, 'good'),
  rate('Wallis', 2020, null),
  rate('Bordeaux', 2002, 'difficult'),
  rate('Bordeaux', 2010, 'good'),
  rate('Zürich', 2023, 'nonsense'),
]

it('counts bottles by rating; no region, vintage or rating is unknown', () => {
  expect(countByRating(wines, ratings)).toEqual({ good: 1, average: 3, difficult: 1, unknown: 28 })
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
    expect(cell('Wallis', 2024)).toEqual({ bottles: 3, rating: 'average', vintages: [2024] })
    expect(cell('Wallis', 2022)).toEqual({ bottles: 0, rating: 'good', vintages: [2022] })
    expect(cell('Wallis', 2020)).toEqual({ bottles: 4, rating: null, vintages: [2020] })
    expect(cell('Zürich', 2023)).toEqual({ bottles: 0, rating: null, vintages: [2023] })
  })

  it('puts older vintages together without picking one of different ratings', () => {
    expect(grid.hasOlder).toBe(true)
    expect(grid.rows[2].cells[0]).toEqual({ bottles: 2, rating: null, vintages: [2002, 2010] })
    expect(grid.rows[0].cells[0]).toEqual({ bottles: 0, rating: null, vintages: [] })
  })

  it('is empty without wines', () => {
    expect(toVintageGrid([], ratings)).toEqual({ years: [], hasOlder: false, rows: [], left: 0 })
  })
})
