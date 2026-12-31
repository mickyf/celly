import type { WineType } from '../constants/wineTypes'
import type { Database } from '../types/database'

type Wine = Database['public']['Tables']['wines']['Row']

/**
 * Wines worth offering for a pairing. Drunken wines never qualify. An empty
 * `wineTypes` means "any type"; otherwise only wines of a selected type count.
 * Among those, prefer wines in their drinking window and fall back to all of
 * them if none is.
 */
export function selectPairableWines<
  T extends Pick<Wine, 'quantity' | 'wine_type' | 'drink_window_start' | 'drink_window_end'>,
>(wines: T[], wineTypes: readonly WineType[], currentYear: number): T[] {
  const candidates = wines.filter(
    (w) =>
      (w.quantity ?? 0) > 0 &&
      (wineTypes.length === 0 || (wineTypes as readonly (string | null)[]).includes(w.wine_type)),
  )
  const inWindow = candidates.filter(
    (w) =>
      !w.drink_window_start ||
      !w.drink_window_end ||
      (currentYear >= w.drink_window_start && currentYear <= w.drink_window_end),
  )
  return inWindow.length > 0 ? inWindow : candidates
}
