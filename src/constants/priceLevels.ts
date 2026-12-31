import type { TFunction } from 'i18next'

/**
 * How much a bottle for a pairing may cost. The CHF ranges are also in
 * `PRICE_LEVELS` of claude-proxy/foodPairing.ts and in the translated labels.
 */
export const PRICE_LEVELS = ['everyday', 'elevated', 'special'] as const

export type PriceLevel = (typeof PRICE_LEVELS)[number]

export function isPriceLevel(value: unknown): value is PriceLevel {
  return typeof value === 'string' && (PRICE_LEVELS as readonly string[]).includes(value)
}

export function getPriceLevelLabel(t: TFunction, level: PriceLevel): string {
  return t(`pairing:priceLevel.${level}`)
}
