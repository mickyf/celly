/** How a wine ages, independent of the vintage. */
export interface Aging {
  /** Years after the vintage until the wine is ready to drink. */
  drinkFromYears: number
  /** How many years it then stays at its best. */
  drinkWindowYears: number
}

const isYears = (value: unknown, min: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= 100

export function parseAging(raw: unknown): Aging | null {
  const { drinkFromYears, drinkWindowYears } = (raw ?? {}) as Partial<Aging>
  return isYears(drinkFromYears, 0) && isYears(drinkWindowYears, 1)
    ? { drinkFromYears, drinkWindowYears }
    : null
}

/**
 * The model tends to fill in a plausible vintage when none was given. Accept one
 * only if the user already had it or typed it.
 */
export function confirmedVintage(
  claimed: unknown,
  wineName: string,
  existingVintage: number | null | undefined,
): number | null {
  if (existingVintage) return existingVintage
  return Number.isInteger(claimed) && new RegExp(`(?<!\\d)${claimed}(?!\\d)`).test(wineName)
    ? (claimed as number)
    : null
}

/** Absolute years for app versions that don't know `aging` yet. */
export function toDrinkingWindow(aging: Aging, vintage: number) {
  const start = vintage + aging.drinkFromYears
  return { start, end: start + aging.drinkWindowYears }
}
