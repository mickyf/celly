import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '../lib/currentUser'
import { showSuccess } from '../lib/showSuccess'
import { supabase } from '../lib/supabase'
import { showMutationError } from '../lib/mutationError'
import { useTranslation } from 'react-i18next'
import type { Tables, TablesInsert, TablesUpdate } from '../types/database'

type TastingNote = Tables<'tasting_notes'>
type NewTastingNote = Omit<TablesInsert<'tasting_notes'>, 'user_id'>
type UpdateTastingNote = TablesUpdate<'tasting_notes'>

/** The notes of one wine, or of all wines. */
export const useTastingNotes = (wineId?: string) => {
  return useQuery({
    queryKey: ['tasting_notes', wineId],
    queryFn: async () => {
      let query = supabase
        .from('tasting_notes')
        .select('id, wine_id, rating, notes, tasted_at, created_at, user_id')
        .order('tasted_at', { ascending: false })

      if (wineId) {
        query = query.eq('wine_id', wineId)
      }

      const { data, error } = await query

      if (error) throw error

      return data as TastingNote[]
    },
  })
}

export const useAddTastingNote = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (note: NewTastingNote) => {
      const userId = await requireUserId()

      const { data, error } = await supabase
        .from('tasting_notes')
        .insert({ ...note, user_id: userId })
        .select()
        .single()

      if (error) throw error

      return data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['tasting_notes', data.wine_id] })
      queryClient.invalidateQueries({ queryKey: ['tasting_notes'] })

      showSuccess(t, 'wines:notifications.noteAdded')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useUpdateTastingNote = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, ...note }: UpdateTastingNote & { id: string }) => {
      const { data, error } = await supabase
        .from('tasting_notes')
        .update(note)
        .eq('id', id)
        .select()
        .single()

      if (error) throw error

      return data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['tasting_notes', data.wine_id] })
      queryClient.invalidateQueries({ queryKey: ['tasting_notes'] })

      showSuccess(t, 'wines:notifications.noteUpdated')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useDeleteTastingNote = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, wineId }: { id: string; wineId: string }) => {
      const { error } = await supabase.from('tasting_notes').delete().eq('id', id)

      if (error) throw error

      return wineId
    },
    onSuccess: (wineId) => {
      queryClient.invalidateQueries({ queryKey: ['tasting_notes', wineId] })
      queryClient.invalidateQueries({ queryKey: ['tasting_notes'] })

      showSuccess(t, 'wines:notifications.noteDeleted')
    },
    onError: (error) => showMutationError(t, error),
  })
}
