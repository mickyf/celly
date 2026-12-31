import type { Tables } from '../types/database'

type Wine = Pick<Tables<'wines'>, 'region' | 'winery_id'>

/** Regions in use, for suggestions that keep the spelling the same. */
export function knownRegions(wines: Pick<Wine, 'region'>[]): string[] {
  return [...new Set(wines.flatMap(({ region }) => region ?? []))].sort((a, b) => a.localeCompare(b, 'de'))
}

/** The region most wines of this winery come from. */
export function usualRegion(wines: Wine[], wineryId: string | null): string | null {
  if (!wineryId) return null
  const counts = new Map<string, number>()
  for (const { region, winery_id } of wines) {
    if (region && winery_id === wineryId) counts.set(region, (counts.get(region) ?? 0) + 1)
  }
  return [...counts].sort(([, a], [, b]) => b - a)[0]?.[0] ?? null
}
