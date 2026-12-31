import type { WineType } from '../constants/wineTypes'
import type { Tables } from '../types/database'

type Wine = Tables<'wines'>

const MAX_NOTES_PER_WINE = 3
const MAX_NOTE_LENGTH = 300

/** What Claude gets to know about a wine. Mirrors `PairingWine` in the claude-proxy function. */
export interface PairingWine {
  id: string
  name: string
  vintage: number | null
  grapes: string[]
  quantity: number | null
  price: number | null
  wineType: string | null
  region: string | null
  winery: { name: string; countryCode: string | null } | null
  drinkWindowStart: number | null
  drinkWindowEnd: number | null
  foodPairings: string | null
  tastingNotes: Array<{ rating: number; notes: string | null }>
}

/**
 * Wines worth offering for a pairing: in stock and, if types are selected, of one
 * of them. The drinking window is deliberately no filter; Claude weighs it.
 */
export function selectPairableWines<T extends Pick<Wine, 'quantity' | 'wine_type'>>(
  wines: T[],
  wineTypes: readonly WineType[],
): T[] {
  return wines.filter(
    (w) =>
      (w.quantity ?? 0) > 0 &&
      (wineTypes.length === 0 || (wineTypes as readonly (string | null)[]).includes(w.wine_type)),
  )
}

/** Joins wineries and tasting notes (expected newest first) onto the wines. */
export function toPairingWines(
  wines: Wine[],
  wineries: Pick<Tables<'wineries'>, 'id' | 'name' | 'country_code'>[],
  tastingNotes: Pick<Tables<'tasting_notes'>, 'wine_id' | 'rating' | 'notes'>[],
): PairingWine[] {
  const wineryById = new Map(wineries.map((w) => [w.id, w]))
  return wines.map((w) => {
    const winery = w.winery_id ? wineryById.get(w.winery_id) : undefined
    return {
      id: w.id,
      name: w.name,
      vintage: w.vintage,
      grapes: w.grapes,
      quantity: w.quantity,
      price: w.price,
      wineType: w.wine_type,
      region: w.region,
      winery: winery ? { name: winery.name, countryCode: winery.country_code } : null,
      drinkWindowStart: w.drink_window_start,
      drinkWindowEnd: w.drink_window_end,
      foodPairings: w.food_pairings,
      tastingNotes: tastingNotes
        .filter((n) => n.wine_id === w.id)
        .slice(0, MAX_NOTES_PER_WINE)
        .map((n) => ({ rating: n.rating, notes: n.notes?.slice(0, MAX_NOTE_LENGTH) ?? null })),
    }
  })
}
