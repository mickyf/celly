import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { requireUserId } from '../lib/currentUser'
import { showSuccess } from '../lib/showSuccess'
import { supabase } from '../lib/supabase'
import { showMutationError } from '../lib/mutationError'
import { useTranslation } from 'react-i18next'
import { resizeImage } from '../lib/imageResize'
import { extractPhotoPath } from '../lib/winePhoto'
import type { Database } from '../types/database'

type Wine = Database['public']['Tables']['wines']['Row']
type NewWine = Omit<Database['public']['Tables']['wines']['Insert'], 'user_id'>
type UpdateWine = Database['public']['Tables']['wines']['Update']

export const useWines = (wineryId?: string) => {
  return useQuery({
    queryKey: wineryId ? ['wines', 'winery', wineryId] : ['wines'],
    queryFn: async () => {
      let query = supabase
        .from('wines')
        .select('*')
        .order('created_at', { ascending: false })

      if (wineryId) {
        query = query.eq('winery_id', wineryId)
      }

      const { data, error } = await query

      if (error) throw error

      return data as Wine[]
    },
  })
}

export const useWine = (id: string) => {
  return useQuery({
    queryKey: ['wines', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wines')
        .select('*')
        .eq('id', id)
        .single()

      if (error) throw error
      return data as Wine
    },
    enabled: !!id,
  })
}

export const useAddWine = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (wine: NewWine) => {
      const userId = await requireUserId()

      // The opening bottles are recorded as an `in` movement rather than written
      // straight to wines.quantity, so the wine's history (and the dashboard
      // chart, which is built from movements) shows the purchase. The quantity
      // trigger applies the movement — inserting both would double-count.
      const openingQuantity = wine.quantity ?? 0

      const { data, error } = await supabase
        .from('wines')
        .insert({ ...wine, quantity: 0, user_id: userId })
        .select()
        .single()

      if (error) throw error

      if (openingQuantity <= 0) return data

      const { error: movementError } = await supabase.from('stock_movements').insert({
        wine_id: data.id,
        user_id: userId,
        movement_type: 'in',
        quantity: openingQuantity,
      })

      if (movementError) throw movementError

      // The trigger has set the real quantity; reflect it without a refetch.
      return { ...data, quantity: openingQuantity }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['stock_movements'] })

      showSuccess(t, 'wines:notifications.wineAdded')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useUpdateWine = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    // No `quantity`: that only changes through stock movements.
    mutationFn: async ({ id, ...wine }: Omit<UpdateWine, 'quantity'> & { id: string }) => {
      const { data, error } = await supabase
        .from('wines')
        .update(wine)
        .eq('id', id)
        .select()
        .single()

      if (error) throw error

      return data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['wines', data.id] })

      showSuccess(t, 'wines:notifications.wineUpdated')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useDeleteWine = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('wines').delete().eq('id', id)

      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wines'] })

      showSuccess(t, 'wines:notifications.wineDeleted')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useUploadWinePhoto = () => {
  const { t } = useTranslation(['wines'])

  return useMutation({
    mutationFn: async ({ file, wineId }: { file: File; wineId: string }) => {
      const userId = await requireUserId()

      const resized = await resizeImage(file)
      const fileExt = resized.name.split('.').pop()
      const fileName = `${wineId}.${fileExt}`
      const filePath = `${userId}/${fileName}`

      const { error: uploadError } = await supabase.storage
        .from('wine-images')
        .upload(filePath, resized, { upsert: true })

      if (uploadError) throw uploadError

      // Bucket is private; consumers resolve the path via useWinePhotoUrl.
      return filePath
    },
    onSuccess: () => {
      showSuccess(t, 'wines:notifications.photoUploaded')
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useDeleteWinePhoto = () => {
  const { t } = useTranslation(['wines'])

  return useMutation({
    mutationFn: async ({ photoUrl }: { photoUrl: string }) => {
      const path = extractPhotoPath(photoUrl)
      if (!path) return

      const { error } = await supabase.storage.from('wine-images').remove([path])

      if (error) throw error
    },
    onError: (error) => showMutationError(t, error),
  })
}

export const useMergeWines = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ sourceId, targetId }: { sourceId: string; targetId: string }) => {
      // Validate that source and target are different
      if (sourceId === targetId) {
        throw new Error(t('wines:errors.cannotMergeSameWine'))
      }

      // Get both wines to combine quantities and handle photo
      const { data: sourceWine, error: sourceError } = await supabase
        .from('wines')
        .select('*')
        .eq('id', sourceId)
        .single()

      if (sourceError) throw sourceError

      const { data: targetWine, error: targetError } = await supabase
        .from('wines')
        .select('*')
        .eq('id', targetId)
        .single()

      if (targetError) throw targetError

      // Update tasting notes from source to target
      const { error: tastingNotesError } = await supabase
        .from('tasting_notes')
        .update({ wine_id: targetId })
        .eq('wine_id', sourceId)

      if (tastingNotesError) throw tastingNotesError

      // Update stock movements from source to target
      const { error: stockMovementsError } = await supabase
        .from('stock_movements')
        .update({ wine_id: targetId })
        .eq('wine_id', sourceId)

      if (stockMovementsError) throw stockMovementsError

      // Update wine locations from source to target
      const { error: wineLocationsError } = await supabase
        .from('wine_locations')
        .update({ wine_id: targetId })
        .eq('wine_id', sourceId)

      if (wineLocationsError) throw wineLocationsError

      // Update target wine quantity (sum of both) and photo if target doesn't have one
      const newQuantity = (targetWine.quantity || 0) + (sourceWine.quantity || 0)
      const updateData: UpdateWine = { quantity: newQuantity }

      // If target doesn't have a photo but source does, use source's photo
      if (!targetWine.photo_url && sourceWine.photo_url) {
        updateData.photo_url = sourceWine.photo_url
      }

      const { error: updateError } = await supabase
        .from('wines')
        .update(updateData)
        .eq('id', targetId)

      if (updateError) throw updateError

      // Delete the source wine (CASCADE will handle related records if any remain)
      const { error: deleteError } = await supabase
        .from('wines')
        .delete()
        .eq('id', sourceId)

      if (deleteError) throw deleteError

      return {
        movedQuantity: sourceWine.quantity || 0,
        totalQuantity: newQuantity,
      }
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['tasting_notes'] })
      queryClient.invalidateQueries({ queryKey: ['stock_movements'] })
      queryClient.invalidateQueries({ queryKey: ['wine_locations'] })

      showSuccess(t, 'wines:notifications.winesMerged', {
        quantity: data.movedQuantity,
        total: data.totalQuantity,
      })
    },
    onError: (error) => showMutationError(t, error),
  })
}
