import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { showMutationError } from '../lib/mutationError'
import { pairingFromRow, type Pairing, type PairingRating } from '../lib/pairingHistory'
import { supabase } from '../lib/supabase'
import type { Json } from '../types/database'

const QUERY_KEY = ['pairings']
const SHOWN_PAIRINGS = 20

const updateCache = (queryClient: QueryClient, update: (pairings: Pairing[]) => Pairing[]) =>
  queryClient.setQueryData<Pairing[]>(QUERY_KEY, (old) => update(old ?? []))

/** The latest pairings, newest first. Older ones stay stored for the taste profile. */
export const usePairings = () =>
  useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pairings')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(SHOWN_PAIRINGS)
      if (error) throw error
      return data.map(pairingFromRow)
    },
  })

export const useAddPairing = () => {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (pairing: Omit<Pairing, 'id' | 'createdAt' | 'ratings'>) => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')
      const { data, error } = await supabase
        .from('pairings')
        .insert({
          user_id: user.id,
          menu: pairing.menu,
          wine_ids: pairing.wineIds,
          wine_types: pairing.wineTypes,
          price_levels: pairing.priceLevels,
          bottles: pairing.bottles,
          language: pairing.language,
          recommendations: pairing.recommendations as unknown as NonNullable<Json>,
          purchase_suggestions: pairing.purchaseSuggestions as unknown as NonNullable<Json>,
        })
        .select()
        .single()
      if (error) throw error
      return pairingFromRow(data)
    },
    onSuccess: (pairing) =>
      updateCache(queryClient, (old) => [pairing, ...old].slice(0, SHOWN_PAIRINGS)),
    onError: (error) => showMutationError(t, error, { hook: 'useAddPairing' }),
  })
}

/** Sets the rating of one recommended wine, or removes it with `null`. */
export const useRatePairing = () => {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      pairing,
      wineId,
      rating,
    }: {
      pairing: Pairing & { id: string }
      wineId: string
      rating: PairingRating | null
    }) => {
      const { [wineId]: _, ...others } = pairing.ratings
      const ratings = rating ? { ...others, [wineId]: rating } : others
      const { error } = await supabase
        .from('pairings')
        .update({ ratings: ratings as unknown as NonNullable<Json> })
        .eq('id', pairing.id)
      if (error) throw error
      return { id: pairing.id, ratings }
    },
    onSuccess: ({ id, ratings }) =>
      updateCache(queryClient, (old) => old.map((p) => (p.id === id ? { ...p, ratings } : p))),
    onError: (error) => showMutationError(t, error, { hook: 'useRatePairing' }),
  })
}

export const useDeletePairing = () => {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('pairings').delete().eq('id', id)
      if (error) throw error
      return id
    },
    onSuccess: (id) => updateCache(queryClient, (old) => old.filter((p) => p.id !== id)),
    onError: (error) => showMutationError(t, error, { hook: 'useDeletePairing' }),
  })
}
