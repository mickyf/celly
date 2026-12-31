import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { rateVintages } from '../lib/claude'
import { requireUserId } from '../lib/currentUser'
import { showMutationError } from '../lib/mutationError'
import { supabase } from '../lib/supabase'
import { fromGuide, fromOwn, mergeRatings, type VintageRating } from '../lib/vintageRatings'

const QUERY_KEY = ['vintage_ratings']

/** The checked guide together with what the user looked up, over all regions. */
export const useVintageRatings = () =>
  useQuery({
    queryKey: QUERY_KEY,
    queryFn: async (): Promise<VintageRating[]> => {
      const [guide, own] = await Promise.all([
        supabase.from('vintage_guide').select('*'),
        supabase.from('vintage_ratings').select('*'),
      ])
      if (guide.error) throw guide.error
      if (own.error) throw own.error
      return mergeRatings(guide.data.map(fromGuide), own.data.map(fromOwn))
    },
  })

/** Looks up several vintages of one region on the web and saves the answers. */
export const useRateVintages = () => {
  const { t, i18n } = useTranslation('wines')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      region,
      country,
      vintages,
    }: {
      region: string
      country: string | null
      vintages: number[]
    }) => {
      const userId = await requireUserId()
      const found = await rateVintages({
        region,
        country,
        vintages,
        language: i18n.language as 'en' | 'de-CH',
      })
      if (!found) throw new Error(t('vintageRating.noAnswer'))
      const ratings = found.map(({ vintage, rating, note, source }) => ({
        region,
        vintage,
        rating,
        note,
        source_url: source?.url ?? null,
        source_title: source?.title ?? null,
        checked_at: new Date().toISOString(),
      }))
      // Shown even if saving fails; the search has been paid for.
      queryClient.setQueryData<VintageRating[]>(QUERY_KEY, (old = []) => [
        ...old.filter((entry) => entry.region !== region || !ratings.some((r) => r.vintage === entry.vintage)),
        ...ratings.map(fromOwn),
      ])
      const { error } = await supabase
        .from('vintage_ratings')
        .upsert(ratings.map((rating) => ({ ...rating, user_id: userId })))
      if (error) throw error
    },
    onError: (error) => showMutationError(t, error, { hook: 'useRateVintages' }),
  })
}
