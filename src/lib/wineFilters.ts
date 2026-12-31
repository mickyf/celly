import type { Database } from '../types/database'
import type { WineFilterValues } from '../components/WineFilters'

type Wine = Database['public']['Tables']['wines']['Row']
type Winery = Database['public']['Tables']['wineries']['Row']

export const DEFAULT_WINE_FILTERS: WineFilterValues = {
  search: '',
  winery: null,
  regions: [],
  grapes: [],
  wineTypes: [],
  bottleSizes: [],
  vintageMin: null,
  vintageMax: null,
  priceMin: null,
  priceMax: null,
  drinkingWindow: 'all',
  dataCompleteness: 'all',
  wineState: 'available',
}

/** Without a range everything matches; with one, a missing value doesn't. */
function isInRange(value: number | null, min: number | null, max: number | null): boolean {
  if (min === null && max === null) return true
  return value !== null && value >= (min ?? -Infinity) && value <= (max ?? Infinity)
}

export function applyWineFilters(
  wines: Wine[],
  wineries: Pick<Winery, 'id' | 'name'>[] | undefined,
  filters: WineFilterValues,
  currentYear: number = new Date().getFullYear(),
): Wine[] {
  return wines.filter((wine) => {
    if (filters.search) {
      const searchLower = filters.search.toLowerCase()
      const wineNameMatch = wine.name?.toLowerCase().includes(searchLower) || false
      const winery = wineries?.find((w) => w.id === wine.winery_id)
      const wineryNameMatch = winery?.name?.toLowerCase().includes(searchLower) || false
      if (!wineNameMatch && !wineryNameMatch) return false
    }

    if (filters.winery && wine.winery_id !== filters.winery) return false

    if (filters.regions.length > 0) {
      if (!wine.region || !filters.regions.includes(wine.region)) return false
    }

    if (filters.grapes.length > 0) {
      const hasMatchingGrape = filters.grapes.some((grape) => wine.grapes?.includes(grape))
      if (!hasMatchingGrape) return false
    }

    if (filters.wineTypes.length > 0) {
      if (!wine.wine_type || !filters.wineTypes.includes(wine.wine_type)) return false
    }

    if (filters.bottleSizes.length > 0) {
      if (!wine.bottle_size || !filters.bottleSizes.includes(wine.bottle_size)) return false
    }

    if (!isInRange(wine.vintage, filters.vintageMin, filters.vintageMax)) return false
    if (!isInRange(wine.price, filters.priceMin, filters.priceMax)) return false

    if (filters.drinkingWindow !== 'all') {
      if (!wine.drink_window_start || !wine.drink_window_end) return false
      const isReady = currentYear >= wine.drink_window_start && currentYear <= wine.drink_window_end
      const isFuture = currentYear < wine.drink_window_start
      const isPast = currentYear > wine.drink_window_end
      if (filters.drinkingWindow === 'ready' && !isReady) return false
      if (filters.drinkingWindow === 'future' && !isFuture) return false
      if (filters.drinkingWindow === 'past' && !isPast) return false
    }

    if (filters.dataCompleteness !== 'all') {
      const isComplete = getMissingFields(wine).length === 0
      if (filters.dataCompleteness === 'complete' && !isComplete) return false
      if (filters.dataCompleteness === 'incomplete' && isComplete) return false
    }

    if (filters.wineState !== 'all') {
      const isDrunken = (wine.quantity ?? 0) === 0
      if (filters.wineState === 'available' && isDrunken) return false
      if (filters.wineState === 'drunken' && !isDrunken) return false
    }

    return true
  })
}

export function countActiveWineFilters(filters: WineFilterValues): number {
  let count = 0
  if (filters.search) count++
  if (filters.winery) count++
  if (filters.regions.length > 0) count++
  if (filters.grapes.length > 0) count++
  if (filters.wineTypes.length > 0) count++
  if (filters.bottleSizes.length > 0) count++
  if (filters.vintageMin !== null || filters.vintageMax !== null) count++
  if (filters.priceMin !== null || filters.priceMax !== null) count++
  if (filters.drinkingWindow !== 'all') count++
  if (filters.dataCompleteness !== 'all') count++
  if (filters.wineState !== 'available') count++
  return count
}

export type DrinkWindowStatus = 'ready' | 'future' | 'past' | 'unknown'

export function getDrinkWindowStatus(
  wine: Pick<Wine, 'drink_window_start' | 'drink_window_end'>,
  currentYear: number = new Date().getFullYear(),
): DrinkWindowStatus {
  const { drink_window_start: start, drink_window_end: end } = wine
  if (start === null || end === null) return 'unknown'
  if (currentYear < start) return 'future'
  if (currentYear > end) return 'past'
  return 'ready'
}

/** Non-vintage wines are usual among these. */
const TYPES_WITHOUT_VINTAGE = ['sparkling', 'port']

/** What a wine lacks for complete data. Photos are left out, as many wines have none. */
export function getMissingFields(wine: Wine) {
  const vintageExpected = wine.vintage !== null || !TYPES_WITHOUT_VINTAGE.includes(wine.wine_type ?? '')
  const missing = {
    winery: wine.winery_id === null,
    wineType: wine.wine_type === null,
    region: !wine.region?.trim(),
    grapes: !wine.grapes?.length,
    vintage: wine.vintage === null && vintageExpected,
    // Relative to the vintage, so there is none without it.
    drinkingWindow:
      (wine.drink_from_years === null || wine.drink_window_years === null) && vintageExpected,
    price: wine.price === null,
    bottleSize: wine.bottle_size === null,
    foodPairings: !wine.food_pairings?.trim(),
  }
  return (Object.keys(missing) as (keyof typeof missing)[]).filter((field) => missing[field])
}

/** Regions have their own page, and Claude can't know the size of the bottle. */
export function wineNeedsEnrichment(wine: Wine): boolean {
  return getMissingFields(wine).some((field) => field !== 'region' && field !== 'bottleSize')
}
