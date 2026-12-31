import type { TFunction } from 'i18next'

export const VINTAGE_RATINGS = ['excellent', 'good', 'average', 'difficult'] as const
export type VintageRatingValue = (typeof VINTAGE_RATINGS)[number]

export const isVintageRating = (value: unknown): value is VintageRatingValue =>
  (VINTAGE_RATINGS as readonly unknown[]).includes(value)

/**
 * A traffic light. Colour-blind people can't tell green from red, so the sign always
 * has to be shown along with the colour. `pale` marks vintages without own bottles.
 */
export const VINTAGE_RATING_LOOKS: Record<
  VintageRatingValue,
  { fill: string; text: string; pale: string; sign: string }
> = {
  excellent: { fill: '#1b6e35', text: '#fff', pale: '#c3e6cb', sign: '★' },
  good: { fill: '#8fd19e', text: '#212529', pale: '#e6f6ea', sign: '▲' },
  average: { fill: '#ffd43b', text: '#212529', pale: '#fff6d1', sign: '●' },
  difficult: { fill: '#c92a2a', text: '#fff', pale: '#fbdcdc', sign: '▼' },
}

export const getVintageRatingLabel = (t: TFunction, rating: VintageRatingValue): string =>
  t(`wines:vintageRating.${rating}`)
