import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '../lib/currentUser'
import { showSuccess } from '../lib/showSuccess'
import { supabase } from '../lib/supabase'
import { showMutationError } from '../lib/mutationError'
import { useTranslation } from 'react-i18next'
import type { Database } from '../types/database'

type StockMovement = Database['public']['Tables']['stock_movements']['Row']
type NewStockMovement = Omit<Database['public']['Tables']['stock_movements']['Insert'], 'user_id'>
type Wine = Database['public']['Tables']['wines']['Row']
type UpdateStockMovement = Database['public']['Tables']['stock_movements']['Update']

export const useStockMovements = (wineId?: string) => {
  return useQuery({
    queryKey: wineId ? ['stock_movements', wineId] : ['stock_movements'],
    queryFn: async () => {
      let query = supabase
        .from('stock_movements')
        .select('id, wine_id, movement_type, quantity, movement_date, notes, user_id, import_batch_id')
        .order('movement_date', { ascending: false })

      if (wineId) {
        query = query.eq('wine_id', wineId)
      }

      const { data, error } = await query

      if (error) throw error
      return data as StockMovement[]
    },
  })
}

export const useAddStockMovement = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    onMutate: async (movement: NewStockMovement) => {
      // Optimistic delta; DB trigger is authoritative — onSuccess refetches the wine.
      await queryClient.cancelQueries({ queryKey: ['wines'] })
      const previousWines = queryClient.getQueryData<Wine[]>(['wines'])
      const delta = movement.movement_type === 'in' ? movement.quantity : -movement.quantity
      queryClient.setQueryData<Wine[]>(['wines'], (old) =>
        old?.map((w) =>
          w.id === movement.wine_id ? { ...w, quantity: (w.quantity ?? 0) + delta } : w,
        ),
      )
      return { previousWines }
    },
    mutationFn: async (movement: NewStockMovement) => {
      const userId = await requireUserId()

      const { data, error } = await supabase
        .from('stock_movements')
        .insert({ ...movement, user_id: userId })
        .select()
        .single()

      if (error) throw error
      return data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['stock_movements'] })
      queryClient.invalidateQueries({ queryKey: ['stock_movements', data.wine_id] })
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['wines', data.wine_id] })

      showSuccess(t, 'wines:notifications.stockMovementAdded')
    },
    onError: (error, _variables, context) => {
      if (context?.previousWines) {
        queryClient.setQueryData(['wines'], context.previousWines)
      }
      showMutationError(t, error)
    },
  })
}

export const useUpdateStockMovement = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, ...movement }: UpdateStockMovement & { id: string }) => {
      const { data, error } = await supabase
        .from('stock_movements')
        .update(movement)
        .eq('id', id)
        .select()
        .single()

      if (error) throw error
      return data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['stock_movements'] })
      queryClient.invalidateQueries({ queryKey: ['stock_movements', data.wine_id] })
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['wines', data.wine_id] })

      showSuccess(t, 'wines:notifications.stockMovementUpdated')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useDeleteStockMovement = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, wineId }: { id: string; wineId: string }) => {
      const { error } = await supabase
        .from('stock_movements')
        .delete()
        .eq('id', id)

      if (error) throw error
      return wineId
    },
    onSuccess: (wineId) => {
      queryClient.invalidateQueries({ queryKey: ['stock_movements'] })
      queryClient.invalidateQueries({ queryKey: ['stock_movements', wineId] })
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['wines', wineId] })

      showSuccess(t, 'wines:notifications.stockMovementDeleted')
    },
    onError: (error) => showMutationError(t, error),
  })
}
