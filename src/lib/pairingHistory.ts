import { isPriceLevel, type PriceLevel } from '../constants/priceLevels'
import { isWineType, type WineType } from '../constants/wineTypes'
import type { Json, Tables } from '../types/database'
import type { PairingRecommendation, PurchaseSuggestion } from './claude'

export const PAIRING_CACHE_TTL_MS = 5 * 60 * 1000

/** The choices for the number of bottles; the last one means "or more". */
export const BOTTLE_COUNTS = [1, 2, 3, 4]

export interface PairingRating {
  fits: boolean
  note: string
  ratedAt: string
}

/** What was asked. Asking the same again shortly after reuses the answer. */
export interface PairingQuestion {
  menu: string
  wineIds: string[]
  /** Part of the question because purchase suggestions depend on it even with the same wines. */
  wineTypes: WineType[]
  priceLevels: PriceLevel[]
  /** How many are needed; 4 stands for four or more. */
  bottles: number
  language: 'en' | 'de-CH'
}

export interface Pairing extends PairingQuestion {
  /** Null while it isn't saved; it then can't be rated. */
  id: string | null
  recommendations: PairingRecommendation[]
  purchaseSuggestions: PurchaseSuggestion[]
  /** By wine id. */
  ratings: Record<string, PairingRating>
  createdAt: number
}

function parseRatings(value: Json): Record<string, PairingRating> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).flatMap(([wineId, rating]) => {
      if (!rating || typeof rating !== 'object' || Array.isArray(rating)) return []
      const { fits, note, ratedAt } = rating
      if (typeof fits !== 'boolean') return []
      return [
        [
          wineId,
          {
            fits,
            note: typeof note === 'string' ? note : '',
            ratedAt: typeof ratedAt === 'string' ? ratedAt : '',
          },
        ],
      ]
    }),
  )
}

export function pairingFromRow(row: Omit<Tables<'pairings'>, 'user_id'>): Pairing {
  return {
    id: row.id,
    menu: row.menu,
    wineIds: row.wine_ids,
    wineTypes: row.wine_types.filter(isWineType),
    priceLevels: row.price_levels.filter(isPriceLevel),
    bottles: row.bottles,
    language: row.language === 'en' ? 'en' : 'de-CH',
    // Written by this app from the validated answer of the Edge Function.
    recommendations: row.recommendations as unknown as PairingRecommendation[],
    purchaseSuggestions: row.purchase_suggestions as unknown as PurchaseSuggestion[],
    ratings: parseRatings(row.ratings),
    createdAt: Date.parse(row.created_at),
  }
}

export function pairingCacheKey({
  menu,
  wineIds,
  wineTypes,
  priceLevels,
  bottles,
  language,
}: PairingQuestion): string {
  return JSON.stringify([
    language,
    menu.trim().toLowerCase().replace(/\s+/g, ' '),
    [...wineIds].sort(),
    [...wineTypes].sort(),
    [...priceLevels].sort(),
    bottles,
  ])
}

export function findCachedPairing(
  history: Pairing[],
  question: PairingQuestion,
  now: number = Date.now(),
  ttlMs: number = PAIRING_CACHE_TTL_MS,
): Pairing | null {
  const key = pairingCacheKey(question)
  return history.find((p) => pairingCacheKey(p) === key && now - p.createdAt < ttlMs) ?? null
}
