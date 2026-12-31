import { isVintageRating, type VintageRatingValue } from '../constants/vintageRatings'
import type { Json, Tables } from '../types/database'

export interface VintageRating {
  region: string
  vintage: number
  /** Null means looked up, but nothing reliable found. */
  rating: VintageRatingValue | null
  /** Only set where the sources judge the colour separately. */
  red: VintageRatingValue | null
  white: VintageRatingValue | null
  note: string
  /** Best first. */
  sources: { url: string; title: string }[]
  /** Only first reports on the harvest so far. */
  preliminary: boolean
  checkedAt: string
}

/** The column is free-form JSON, and the URLs end up in links. */
function parseSources(value: Json): VintageRating['sources'] {
  return (Array.isArray(value) ? value : []).flatMap((source) => {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return []
    const { url, title } = source
    if (typeof url !== 'string' || !url.startsWith('https://')) return []
    return [{ url, title: typeof title === 'string' ? title : '' }]
  })
}

const toRating = (value: string | null) => (isVintageRating(value) ? value : null)

export function fromGuide(row: Tables<'vintage_guide'>): VintageRating {
  return {
    region: row.region,
    vintage: row.vintage,
    rating: toRating(row.rating),
    red: toRating(row.rating_red),
    white: toRating(row.rating_white),
    note: row.note,
    sources: parseSources(row.sources),
    preliminary: row.preliminary,
    checkedAt: row.checked_at,
  }
}

export function fromOwn(row: Omit<Tables<'vintage_ratings'>, 'user_id'>): VintageRating {
  return {
    region: row.region,
    vintage: row.vintage,
    rating: toRating(row.rating),
    red: null,
    white: null,
    note: row.note,
    sources: parseSources([{ url: row.source_url, title: row.source_title }]),
    preliminary: false,
    checkedAt: row.checked_at,
  }
}

/** How the vintage was for this type of wine; the whole region if that isn't known. */
export function ratingFor(
  entry: Pick<VintageRating, 'rating' | 'red' | 'white'>,
  wineType: string | null,
): VintageRatingValue | null {
  const own = wineType === 'red' ? entry.red : wineType === 'white' ? entry.white : null
  return own ?? entry.rating
}

/** The checked guide counts first; what the user looked up fills its gaps. */
export function mergeRatings(guide: VintageRating[], own: VintageRating[]): VintageRating[] {
  const byKey = new Map<string, VintageRating>()
  for (const entry of [...own, ...guide]) {
    const key = `${entry.region}|${entry.vintage}`
    if (entry.rating || !byKey.has(key)) byKey.set(key, entry)
  }
  return [...byKey.values()]
}
