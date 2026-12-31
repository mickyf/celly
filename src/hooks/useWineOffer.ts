import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { findWineOffer, offerImageToFile, type WineOffer } from '../lib/claude'
import { showMutationError } from '../lib/mutationError'
import type { Json } from '../types/database'
import { useUpdateWine, useUploadWinePhoto } from './useWines'

/** Searches the web for the price and, if asked, a picture of one wine. */
export const useFindWineOffer = () => {
  const { t } = useTranslation('wines')
  return useMutation({
    mutationFn: findWineOffer,
    onError: (error) => showMutationError(t, error, { title: t('offer.error'), hook: 'useFindWineOffer' }),
  })
}

/** Saves what the user picked from a search result. */
export const useApplyWineOffer = () => {
  const updateWine = useUpdateWine()
  const uploadPhoto = useUploadWinePhoto()
  return useMutation({
    mutationFn: async ({ wineId, offer, image }: { wineId: string } & Partial<WineOffer>) => {
      const photo_url = image
        ? await uploadPhoto.mutateAsync({ file: offerImageToFile(image), wineId })
        : undefined
      if (!offer && !photo_url) return
      await updateWine.mutateAsync({
        id: wineId,
        ...(offer && { price: offer.price, price_source: offer.source as unknown as Json }),
        ...(photo_url && { photo_url }),
      })
    },
    // Both inner mutations show their own errors.
  })
}
