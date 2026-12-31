import type { VintageRatingValue } from '../constants/vintageRatings'
import type { Tables } from '../types/database'
import { ratingFor, type VintageRating } from './vintageRatings'

type Wine = Pick<Tables<'wines'>, 'region' | 'vintage' | 'quantity' | 'winery_id' | 'wine_type'>
type Rating = Pick<VintageRating, 'region' | 'vintage' | 'rating' | 'red' | 'white'>

/** Years with a column of their own; older ones share the first column. */
const SHOWN_YEARS = 11

export interface VintageCell {
  bottles: number
  /** Null if unknown, or if the vintages in a shared column differ. */
  rating: VintageRatingValue | null
  /** Own vintages, or just the year of the column if there are none. */
  vintages: number[]
  /** The type of the own wines if they share one; the rating is for that type. */
  wineType: string | null
}

export interface VintageRow {
  region: string
  bottles: number
  /** For telling apart regions that share their name with a city. */
  wineryId: string | null
  /** One per column: the older vintages first, then every year. */
  cells: VintageCell[]
}

export type RatingCounts = Record<VintageRatingValue | 'unknown', number>

const toKey = (region: string, vintage: number) => `${region}|${vintage}`

function ratingLookup(ratings: Rating[]) {
  const byKey = new Map(ratings.map((entry) => [toKey(entry.region, entry.vintage), entry]))
  return (region: string, vintage: number, wineType: string | null) => {
    const entry = byKey.get(toKey(region, vintage))
    return entry ? ratingFor(entry, wineType) : null
  }
}

/** Bottles in stock by how good their vintage was. */
export function countByRating(wines: Wine[], ratings: Rating[]): RatingCounts {
  const getRating = ratingLookup(ratings)
  const counts: RatingCounts = { good: 0, average: 0, difficult: 0, unknown: 0 }
  for (const { region, vintage, quantity, wine_type } of wines) {
    counts[(region && vintage && getRating(region, vintage, wine_type)) || 'unknown'] += quantity ?? 0
  }
  return counts
}

/** The cellar as a vintage chart: regions with the most bottles first. */
export function toVintageGrid(wines: Wine[], ratings: Rating[]) {
  const getRating = ratingLookup(ratings)
  const stock = wines.flatMap(({ region, vintage, quantity, winery_id, wine_type }) =>
    region && vintage && (quantity ?? 0) > 0
      ? [{ region, vintage, quantity: quantity ?? 0, winery_id, wine_type }]
      : [],
  )
  const newest = Math.max(...stock.map((wine) => wine.vintage))
  const years =
    stock.length > 0 ? Array.from({ length: SHOWN_YEARS }, (_, i) => newest - SHOWN_YEARS + 1 + i) : []
  const oldest = years[0]

  const toCell = (region: string, wanted: (vintage: number) => boolean, year?: number): VintageCell => {
    const own = stock.filter((wine) => wine.region === region && wanted(wine.vintage))
    const vintages = [...new Set(own.map((wine) => wine.vintage))].sort()
    if (vintages.length === 0 && year) vintages.push(year)
    const types = new Set(own.map((wine) => wine.wine_type))
    const wineType = types.size === 1 ? [...types][0] : null
    const found = new Set(vintages.map((vintage) => getRating(region, vintage, wineType)))
    return {
      bottles: own.reduce((sum, wine) => sum + wine.quantity, 0),
      rating: found.size === 1 ? [...found][0] : null,
      vintages,
      wineType,
    }
  }

  const rows = [...new Set(stock.map((wine) => wine.region))]
    .map((region): VintageRow => {
      const cells = [
        toCell(region, (vintage) => vintage < oldest),
        ...years.map((year) => toCell(region, (vintage) => vintage === year, year)),
      ]
      return {
        region,
        bottles: cells.reduce((sum, cell) => sum + cell.bottles, 0),
        wineryId: stock.find((wine) => wine.region === region)?.winery_id ?? null,
        cells,
      }
    })
    .sort((a, b) => b.bottles - a.bottles || a.region.localeCompare(b.region, 'de'))

  const placed = rows.reduce((sum, row) => sum + row.bottles, 0)
  const total = wines.reduce((sum, wine) => sum + (wine.quantity ?? 0), 0)
  return { years, hasOlder: rows.some((row) => row.cells[0].bottles > 0), rows, left: total - placed }
}
