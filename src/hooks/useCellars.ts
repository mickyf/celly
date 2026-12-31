import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '../lib/currentUser'
import { showMutationError } from '../lib/mutationError'
import { showSuccess } from '../lib/showSuccess'
import { supabase } from '../lib/supabase'
import { useTranslation } from 'react-i18next'
import type { Tables, TablesInsert } from '../types/database'

type Cellar = Tables<'cellars'>
type NewCellar = Omit<TablesInsert<'cellars'>, 'user_id'>

export const useCellars = () => {
    return useQuery({
        queryKey: ['cellars'],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('cellars')
                .select('id, name')
                .order('name', { ascending: true })

            if (error) throw error
            return data as Cellar[]
        },
    })
}

export const useAddCellar = () => {
    const { t } = useTranslation(['wines'])
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (cellar: NewCellar) => {
            const userId = await requireUserId()

            const { data, error } = await supabase
                .from('cellars')
                .insert({ ...cellar, user_id: userId })
                .select()
                .single()

            if (error) throw error
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['cellars'] })
            showSuccess(t, 'wines:notifications.cellarAdded')
        },
        onError: (error) => showMutationError(t, error, { hook: 'useAddCellar' }),
    })
}
