import type { Tables } from '../types/database'

type Wine = Tables<'wines'>
type RelativeWindow = Pick<Wine, 'vintage' | 'drink_from_years' | 'drink_window_years'>

/** Same rule as the `derive_drink_window` trigger: without a vintage there is no window. */
export function getDrinkWindow({
  vintage,
  drink_from_years: from,
  drink_window_years: years,
}: RelativeWindow): { start: number | null; end: number | null } {
  if (vintage === null || from === null) return { start: null, end: null }
  const start = vintage + from
  return { start, end: years === null ? null : start + years }
}

/** What another vintage of the same wine has in common with this one. */
export function toNewVintage(wine: Wine) {
  return {
    name: wine.name,
    winery_id: wine.winery_id,
    wine_type: wine.wine_type,
    region: wine.region,
    grapes: wine.grapes,
    bottle_size: wine.bottle_size,
    drink_from_years: wine.drink_from_years,
    drink_window_years: wine.drink_window_years,
    food_pairings: wine.food_pairings,
  }
}
