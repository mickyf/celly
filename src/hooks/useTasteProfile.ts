import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { generateTasteProfile } from '../lib/claude'
import { showMutationError } from '../lib/mutationError'
import { pairingFromRow } from '../lib/pairingHistory'
import { supabase } from '../lib/supabase'
import { parseTasteProfile, TASTE_PROFILE_KEY, toTasteData, type TasteProfile } from '../lib/tasteProfile'
import type { Json } from '../types/database'
import { useUpdateUserSetting, useUserSetting } from './useUserSettings'

const MAX_RATED = 100

export const useTasteProfile = () => {
  const { data, isLoading } = useUserSetting(TASTE_PROFILE_KEY)
  return { profile: parseTasteProfile(data?.value), isLoading }
}

export const useSaveTasteProfile = () => {
  const update = useUpdateUserSetting()
  return {
    isPending: update.isPending,
    save: (profile: TasteProfile) =>
      update.mutateAsync({ key: TASTE_PROFILE_KEY, value: { ...profile } as NonNullable<Json> }),
  }
}

/** Lets Claude write a draft. It is only saved once the user has seen it. */
export const useGenerateTasteProfile = () => {
  const { t, i18n } = useTranslation(['settings', 'common'])
  return useMutation({
    mutationFn: async (currentProfile: string): Promise<TasteProfile> => {
      const generatedAt = new Date().toISOString()
      const [wines, wineries, withdrawals, tastingNotes, pairings] = await Promise.all([
        supabase.from('wines').select('id, name, vintage, wine_type, grapes, quantity, winery_id'),
        supabase.from('wineries').select('id, country_code'),
        supabase.from('stock_movements').select('wine_id, quantity').eq('movement_type', 'out'),
        supabase
          .from('tasting_notes')
          .select('wine_id, rating, notes')
          .order('tasted_at', { ascending: false })
          .limit(MAX_RATED),
        supabase
          .from('pairings')
          .select('*')
          .neq('ratings', '{}')
          .order('created_at', { ascending: false })
          .limit(MAX_RATED),
      ])
      for (const { error } of [wines, wineries, withdrawals, tastingNotes, pairings]) {
        if (error) throw error
      }
      const text = await generateTasteProfile({
        currentProfile: currentProfile.trim() || null,
        ...toTasteData({
          wines: wines.data ?? [],
          wineries: wineries.data ?? [],
          withdrawals: withdrawals.data ?? [],
          tastingNotes: tastingNotes.data ?? [],
          pairings: (pairings.data ?? []).map(pairingFromRow),
        }),
        language: i18n.language as 'en' | 'de-CH',
      })
      if (!text) throw new Error(t('settings:taste.noDraft'))
      return { text, generatedAt }
    },
    onError: (error) => showMutationError(t, error, { hook: 'useGenerateTasteProfile' }),
  })
}
