import type { TFunction } from 'i18next'

export const VINTAGE_RATINGS = ['good', 'average', 'difficult'] as const
export type VintageRatingValue = (typeof VINTAGE_RATINGS)[number]

export const isVintageRating = (value: unknown): value is VintageRatingValue =>
  (VINTAGE_RATINGS as readonly unknown[]).includes(value)

/**
 * Blue and orange around a light gray stay apart for colour-blind people too, unlike
 * green and red. The sign says the same without any colour. `pale` marks vintages
 * without own bottles.
 */
export const VINTAGE_RATING_LOOKS: Record<
  VintageRatingValue,
  { fill: string; text: string; pale: string; sign: string }
> = {
  good: { fill: '#1971c2', text: '#fff', pale: '#dbeafa', sign: '▲' },
  average: { fill: '#ced4da', text: '#212529', pale: '#f1f3f5', sign: '●' },
  difficult: { fill: '#c2410c', text: '#fff', pale: '#fbe3d8', sign: '▼' },
}

export const getVintageRatingLabel = (t: TFunction, rating: VintageRatingValue): string =>
  t(`wines:vintageRating.${rating}`)
