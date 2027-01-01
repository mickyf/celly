import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  requestsFromRows,
  toBuyingData,
  toFeedback,
  withNumbers,
  type BuyingIdea,
  type BuyingMode,
  type BuyingRequest,
  type BuyingWish,
} from '../lib/buyingIdeas'
import { getBuyingIdeas } from '../lib/claude'
import { requireUserId } from '../lib/currentUser'
import { showMutationError } from '../lib/mutationError'
import { supabase } from '../lib/supabase'
import { parseTasteProfile, TASTE_PROFILE_KEY } from '../lib/tasteProfile'
import type { Json } from '../types/database'

const QUERY_KEY = ['buying_ideas']

const updateCache = (queryClient: QueryClient, update: (old: BuyingRequest[]) => BuyingRequest[]) =>
  queryClient.setQueryData<BuyingRequest[]>(QUERY_KEY, (old) => update(old ?? []))

/** Every request with its ideas, newest first. */
export const useBuyingRequests = () =>
  useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('buying_ideas')
        .select('*')
        .order('created_at', { ascending: false })
        .order('position')
      if (error) throw error
      return requestsFromRows(data)
    },
  })

/** Asks Claude. The ideas still have to be saved with `useAddBuyingRequest()`. */
export const useAskBuyingIdeas = () => {
  const { t, i18n } = useTranslation('buying')
  return useMutation({
    mutationFn: async ({
      mode,
      wish,
      history,
    }: {
      mode: BuyingMode
      wish: BuyingWish
      history: BuyingRequest[]
    }): Promise<BuyingRequest> => {
      const yearAgo = new Date()
      yearAgo.setFullYear(yearAgo.getFullYear() - 1)
      const [wines, wineries, withdrawals, tastingNotes, profile] = await Promise.all([
        supabase.from('wines').select('id, name, vintage, wine_type, grapes, quantity, winery_id, price, region'),
        supabase.from('wineries').select('id, name, country_code'),
        supabase
          .from('stock_movements')
          .select('wine_id, quantity')
          .eq('movement_type', 'out')
          .gte('movement_date', yearAgo.toISOString()),
        supabase
          .from('tasting_notes')
          .select('wine_id, rating')
          .order('tasted_at', { ascending: false }),
        supabase.from('user_settings').select('value').eq('key', TASTE_PROFILE_KEY).maybeSingle(),
      ])
      for (const { error } of [wines, wineries, withdrawals, tastingNotes, profile]) {
        if (error) throw error
      }
      const { summaries, types } = toBuyingData({
        wines: wines.data ?? [],
        wineries: wineries.data ?? [],
        withdrawals: withdrawals.data ?? [],
        tastingNotes: tastingNotes.data ?? [],
      })
      const ideas = await getBuyingIdeas({
        mode,
        wines: summaries.map((summary) => summary.line),
        types,
        tasteProfile: parseTasteProfile(profile.data?.value)?.text ?? null,
        ...toFeedback(history),
        ...wish,
        language: i18n.language as 'en' | 'de-CH',
      })
      if (!ideas) throw new Error(t('noAnswer'))
      return { id: null, mode, wish, createdAt: Date.now(), ideas: withNumbers(ideas, summaries, wish) }
    },
    onError: (error) => showMutationError(t, error, { hook: 'useAskBuyingIdeas' }),
  })
}

export const useAddBuyingRequest = () => {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ mode, wish, ideas, createdAt }: BuyingRequest) => {
      const userId = await requireUserId()
      const requestId = crypto.randomUUID()
      const { data, error } = await supabase
        .from('buying_ideas')
        .insert(
          ideas.map(({ wine, explanation, known, verdict, note }, position) => ({
            user_id: userId,
            request_id: requestId,
            position,
            mode,
            wine_types: wish.wineTypes,
            price_levels: wish.priceLevels,
            wine,
            explanation,
            known: known as Json,
            verdict,
            note,
            created_at: new Date(createdAt).toISOString(),
          })),
        )
        .select()
        .order('position')
      if (error) throw error
      return requestsFromRows(data)[0]
    },
    onSuccess: (request) => updateCache(queryClient, (old) => [request, ...old]),
    onError: (error) => showMutationError(t, error, { hook: 'useAddBuyingRequest' }),
  })
}

/** Sets what the user thinks of an idea; `verdict: null` takes it back. */
export const useJudgeBuyingIdea = () => {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, verdict, note }: Pick<BuyingIdea, 'verdict' | 'note'> & { id: string }) => {
      const { error } = await supabase.from('buying_ideas').update({ verdict, note }).eq('id', id)
      if (error) throw error
      return { id, verdict, note }
    },
    onSuccess: (judged) =>
      updateCache(queryClient, (old) =>
        old.map((request) => ({
          ...request,
          ideas: request.ideas.map((idea) => (idea.id === judged.id ? { ...idea, ...judged } : idea)),
        })),
      ),
    onError: (error) => showMutationError(t, error, { hook: 'useJudgeBuyingIdea' }),
  })
}

export const useDeleteBuyingRequest = () => {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('buying_ideas').delete().eq('request_id', id)
      if (error) throw error
      return id
    },
    onSuccess: (id) => updateCache(queryClient, (old) => old.filter((request) => request.id !== id)),
    onError: (error) => showMutationError(t, error, { hook: 'useDeleteBuyingRequest' }),
  })
}
