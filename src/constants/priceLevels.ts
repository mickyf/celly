import type { TFunction } from 'i18next'

/**
 * How much a bottle may cost, for pairings and buying ideas. The CHF ranges are also in
 * `PRICE_LEVELS` of claude-proxy/foodPairing.ts and in the translated labels.
 */
export const PRICE_LEVELS = ['everyday', 'elevated', 'special'] as const

export type PriceLevel = (typeof PRICE_LEVELS)[number]

export function isPriceLevel(value: unknown): value is PriceLevel {
  return typeof value === 'string' && (PRICE_LEVELS as readonly string[]).includes(value)
}

export function getPriceLevel(price: number): PriceLevel {
  if (price <= 30) return 'everyday'
  return price <= 50 ? 'elevated' : 'special'
}

export function getPriceLevelLabel(t: TFunction, level: PriceLevel): string {
  return t(`pairing:priceLevel.${level}`)
}

export function getPriceLevelOptions(t: TFunction): { value: PriceLevel; label: string }[] {
  return PRICE_LEVELS.map((level) => ({ value: level, label: getPriceLevelLabel(t, level) }))
}
