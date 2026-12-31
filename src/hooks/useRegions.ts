import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { findRegions } from '../lib/claude'
import { showMutationError } from '../lib/mutationError'
import { knownRegions } from '../lib/regions'
import { showSuccess } from '../lib/showSuccess'
import { supabase } from '../lib/supabase'
import type { Tables } from '../types/database'

type Wine = Tables<'wines'>
type Winery = Tables<'wineries'>

/** Lets Claude suggest regions, by wine id. Nothing is saved. */
export const useFindRegions = () => {
  const { t } = useTranslation('wines')
  return useMutation({
    mutationFn: async ({
      wines,
      allWines,
      wineries,
    }: {
      wines: Wine[]
      allWines: Wine[]
      wineries: Winery[]
    }): Promise<Record<string, string>> => {
      const wineryById = new Map(wineries.map((winery) => [winery.id, winery]))
      const regions = await findRegions({
        wines: wines.map(({ name, winery_id, grapes }) => {
          const winery = winery_id ? wineryById.get(winery_id) : undefined
          return [name, winery?.name, winery?.country_code, grapes.join('/')].filter(Boolean).join(', ')
        }),
        known: knownRegions(allWines),
      })
      if (!regions) throw new Error(t('regions.noAnswer'))
      return Object.fromEntries(
        wines.flatMap(({ id }, i) => (regions[i] ? [[id, regions[i]] as const] : [])),
      )
    },
    onError: (error) => showMutationError(t, error, { hook: 'useFindRegions' }),
  })
}

/** Saves regions by wine id, with one request per region. */
export const useSaveRegions = () => {
  const { t } = useTranslation('wines')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (regions: Record<string, string>) => {
      const idsByRegion = new Map<string, string[]>()
      for (const [id, region] of Object.entries(regions)) {
        idsByRegion.set(region, [...(idsByRegion.get(region) ?? []), id])
      }
      const results = await Promise.all(
        [...idsByRegion].map(([region, ids]) => supabase.from('wines').update({ region }).in('id', ids)),
      )
      for (const { error } of results) if (error) throw error
      return Object.keys(regions).length
    },
    onSuccess: (count) => showSuccess(t, 'wines:notifications.regionsSaved', { count }),
    onError: (error) => showMutationError(t, error, { hook: 'useSaveRegions' }),
    // Even if one request failed, the others were saved.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['wines'] }),
  })
}
