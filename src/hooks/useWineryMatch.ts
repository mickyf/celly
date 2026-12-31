import Fuse from 'fuse.js'
import * as Sentry from '@sentry/react'
import { supabase } from '../lib/supabase'
import type { Tables } from '../types/database'
import { useAddWinery } from './useWineries'

export type KnownWinery = Pick<Tables<'wineries'>, 'id' | 'name'>

/** Lower is stricter. 0.3 treats "Château" and "Chateau" as the same. */
const MATCH_THRESHOLD = 0.3

export function findWinery(wineries: KnownWinery[], name: string): KnownWinery | null {
  return new Fuse(wineries, { keys: ['name'], threshold: MATCH_THRESHOLD }).search(name)[0]?.item ?? null
}

/** Those with a country; the others are too incomplete to match against. */
export async function loadKnownWineries(): Promise<KnownWinery[]> {
  const { data } = await supabase.from('wineries').select('id, name, country_code').order('name')
  return (data ?? []).filter((winery) => winery.country_code !== null)
}

/**
 * Finds the winery Claude named among the known ones, or creates it and adds it to
 * the list. Returns null if that fails: the rest of an enrichment is worth keeping.
 */
export function useWineryMatch() {
  const addWinery = useAddWinery()
  return async (
    wineries: KnownWinery[],
    { name, countryCode }: { name: string; countryCode: string },
  ): Promise<{ winery: KnownWinery; created: boolean } | null> => {
    const known = findWinery(wineries, name)
    if (known) return { winery: known, created: false }
    try {
      const winery = await addWinery.mutateAsync({ name, country_code: countryCode })
      wineries.push(winery)
      return { winery, created: true }
    } catch (error) {
      Sentry.captureException(error, {
        level: 'warning',
        tags: { source: 'wine-enrichment', op: 'create-winery' },
      })
      return null
    }
  }
}
