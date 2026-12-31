import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '../lib/currentUser'
import { showSuccess } from '../lib/showSuccess'
import { supabase } from '../lib/supabase'
import { showMutationError } from '../lib/mutationError'
import { useTranslation } from 'react-i18next'
import type { Tables, TablesInsert, TablesUpdate } from '../types/database'

type Winery = Tables<'wineries'>
type NewWinery = Omit<TablesInsert<'wineries'>, 'user_id'>
type UpdateWinery = TablesUpdate<'wineries'>

export const useWineries = () => {
  return useQuery({
    queryKey: ['wineries'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wineries')
        .select('id, name, country_code')
        .order('name', { ascending: true })

      if (error) throw error
      return data as Winery[]
    },
  })
}

export const useWinery = (id: string) => {
  return useQuery({
    queryKey: ['wineries', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wineries')
        .select('*')
        .eq('id', id)
        .single()

      if (error) throw error
      return data as Winery
    },
    enabled: !!id,
  })
}

export const useWineryWineCount = (wineryId: string) => {
  return useQuery({
    queryKey: ['wineries', wineryId, 'wineCount'],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('wines')
        .select('*', { count: 'exact', head: true })
        .eq('winery_id', wineryId)

      if (error) throw error
      return count || 0
    },
    enabled: !!wineryId,
  })
}

export const useAddWinery = () => {
  const { t } = useTranslation(['wineries'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (winery: NewWinery) => {
      const userId = await requireUserId()

      const { data, error } = await supabase
        .from('wineries')
        .insert({ ...winery, user_id: userId })
        .select()
        .single()

      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wineries'] })

      showSuccess(t, 'wineries:notifications.wineryAdded')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useUpdateWinery = () => {
  const { t } = useTranslation(['wineries'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, ...winery }: UpdateWinery & { id: string }) => {
      const { data, error } = await supabase
        .from('wineries')
        .update(winery)
        .eq('id', id)
        .select()
        .single()

      if (error) throw error
      return data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['wineries'] })
      queryClient.invalidateQueries({ queryKey: ['wineries', data.id] })

      showSuccess(t, 'wineries:notifications.wineryUpdated')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useDeleteWinery = () => {
  const { t } = useTranslation(['wineries'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      // Check wine count before deleting
      const { count } = await supabase
        .from('wines')
        .select('*', { count: 'exact', head: true })
        .eq('winery_id', id)

      if (count && count > 0) {
        throw new Error(t('wineries:errors.hasWines', { count }))
      }

      const { error } = await supabase.from('wineries').delete().eq('id', id)

      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wineries'] })

      showSuccess(t, 'wineries:notifications.wineryDeleted')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useMergeWineries = () => {
  const { t } = useTranslation(['wineries'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ sourceId, targetId }: { sourceId: string; targetId: string }) => {
      // Validate that source and target are different
      if (sourceId === targetId) {
        throw new Error(t('wineries:errors.cannotMergeSameWinery'))
      }

      // Get wine count for source winery
      const { count } = await supabase
        .from('wines')
        .select('*', { count: 'exact', head: true })
        .eq('winery_id', sourceId)

      // Update all wines from source winery to target winery
      const { error: updateError } = await supabase
        .from('wines')
        .update({ winery_id: targetId })
        .eq('winery_id', sourceId)

      if (updateError) throw updateError

      // Delete the source winery (now that no wines reference it)
      const { error: deleteError } = await supabase
        .from('wineries')
        .delete()
        .eq('id', sourceId)

      if (deleteError) throw deleteError

      return { movedWineCount: count || 0 }
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['wineries'] })
      queryClient.invalidateQueries({ queryKey: ['wines'] })

      showSuccess(t, 'wineries:notifications.wineriesMerged', { count: data.movedWineCount })
    },
    onError: (error) => showMutationError(t, error),
  })
}
