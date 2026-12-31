import type { Json, Tables } from '../types/database'
import type { Pairing } from './pairingHistory'

export const TASTE_PROFILE_KEY = 'taste_profile'
export const MAX_PROFILE_LENGTH = 1500
/** From this many new ratings on, the app suggests updating the profile. */
export const RATINGS_FOR_UPDATE = 5

export interface TasteProfile {
  text: string
  /** When ratings last went into it; editing by hand doesn't change this. */
  generatedAt: string | null
}

export function parseTasteProfile(value: Json | undefined): TasteProfile | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { text, generatedAt } = value
  if (typeof text !== 'string' || !text.trim()) return null
  return { text, generatedAt: typeof generatedAt === 'string' ? generatedAt : null }
}

/** Ratings the profile doesn't know about yet. */
export function countNewRatings(
  profile: TasteProfile | null,
  pairings: Pick<Pairing, 'ratings'>[],
  tastingNotes: Pick<Tables<'tasting_notes'>, 'created_at'>[],
): number {
  const since = profile?.generatedAt ? Date.parse(profile.generatedAt) : 0
  const dates = [
    ...pairings.flatMap((p) => Object.values(p.ratings).map((r) => r.ratedAt)),
    ...tastingNotes.map((n) => n.created_at ?? ''),
  ]
  return dates.filter((date) => Date.parse(date) > since).length
}

type Wine = Pick<
  Tables<'wines'>,
  'id' | 'name' | 'vintage' | 'wine_type' | 'grapes' | 'quantity' | 'winery_id'
>

interface TasteSources {
  wines: Wine[]
  wineries: Pick<Tables<'wineries'>, 'id' | 'country_code'>[]
  /** Withdrawals only. */
  withdrawals: Pick<Tables<'stock_movements'>, 'wine_id' | 'quantity'>[]
  /** Newest first, like the pairings. */
  tastingNotes: Pick<Tables<'tasting_notes'>, 'wine_id' | 'rating' | 'notes'>[]
  pairings: Pick<Pairing, 'menu' | 'recommendations' | 'ratings'>[]
}

/** Condenses everything known about the user's taste into one line per item. */
export function toTasteData({ wines, wineries, withdrawals, tastingNotes, pairings }: TasteSources) {
  const countries = new Map(wineries.map((w) => [w.id, w.country_code]))
  const labels = new Map(
    wines.map((wine) => {
      const facts = [
        wine.wine_type,
        wine.grapes.join('/'),
        wine.winery_id && countries.get(wine.winery_id),
      ].filter(Boolean)
      const name = `${wine.name}${wine.vintage ? ` ${wine.vintage}` : ''}`
      return [wine.id, facts.length > 0 ? `${name} (${facts.join(', ')})` : name]
    }),
  )
  const bottles = new Map<string, number>()
  for (const { wine_id, quantity } of withdrawals) {
    bottles.set(wine_id, (bottles.get(wine_id) ?? 0) + quantity)
  }

  return {
    drunk: [...bottles]
      .sort(([, a], [, b]) => b - a)
      .flatMap(([id, count]) => (labels.has(id) ? [`${count}x ${labels.get(id)}`] : [])),
    cellar: wines
      .filter((w) => (w.quantity ?? 0) > 0)
      .sort((a, b) => (b.quantity ?? 0) - (a.quantity ?? 0))
      .map((w) => `${w.quantity}x ${labels.get(w.id)}`),
    tastings: tastingNotes.flatMap(({ wine_id, rating, notes }) =>
      labels.has(wine_id) ? [`${rating}/5 ${labels.get(wine_id)}${notes ? `: ${notes}` : ''}`] : [],
    ),
    pairingRatings: pairings.flatMap(({ menu, recommendations, ratings }) =>
      recommendations.flatMap(({ wineId, wineName }) => {
        const rating = ratings[wineId]
        if (!rating) return []
        return [
          `${rating.fits ? 'fits' : "doesn't fit"}: ${labels.get(wineId) ?? wineName} with ${menu.slice(0, 120)}${rating.note ? `: ${rating.note}` : ''}`,
        ]
      }),
    ),
  }
}
