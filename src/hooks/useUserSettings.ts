import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '../lib/currentUser'
import { showSuccess } from '../lib/showSuccess'
import { supabase } from '../lib/supabase'
import { useTranslation } from 'react-i18next'
import { showMutationError } from '../lib/mutationError'
import type { Database } from '../types/database'

type UserSettingRow = Database['public']['Tables']['user_settings']['Row']
type Json = Database['public']['Tables']['user_settings']['Row']['value']

export const useUserSettings = () => {
    return useQuery<UserSettingRow[]>({
        queryKey: ['user_settings'],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('user_settings')
                .select('*')

            if (error) throw error
            return data ?? []
        },
    })
}

export const useUserSetting = (key: string) => {
    return useQuery<UserSettingRow | null>({
        queryKey: ['user_settings', key],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('user_settings')
                .select('*')
                .eq('key', key)
                .maybeSingle()

            if (error) throw error
            return data
        },
    })
}

export const useUpdateUserSetting = () => {
    const { t } = useTranslation(['common'])
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async ({ key, value }: { key: string; value: Json }) => {
            const userId = await requireUserId()

            const { data, error } = await supabase
                .from('user_settings')
                .upsert(
                    {
                        user_id: userId,
                        key,
                        value,
                        updated_at: new Date().toISOString(),
                    },
                    { onConflict: 'user_id,key' },
                )
                .select()
                .single()

            if (error) throw error
            return data
        },
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: ['user_settings'] })
            queryClient.invalidateQueries({ queryKey: ['user_settings', variables.key] })

            showSuccess(t, 'common:notifications.settingUpdated')
        },
        onError: (error) => showMutationError(t, error),
    })
}
