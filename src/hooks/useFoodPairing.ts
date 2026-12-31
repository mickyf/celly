import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getFoodPairing, type PairingResponse } from '../lib/claude'
import { showMutationError } from '../lib/mutationError'
import * as Sentry from '@sentry/react'
import type { PriceLevel } from '../constants/priceLevels'
import type { WineType } from '../constants/wineTypes'
import type { PairingWine } from '../lib/pairableWines'

interface PairingRequest {
  menu: string
  /** Can be empty: Claude then only suggests what to buy. */
  wines: PairingWine[]
  wineTypes?: WineType[]
  priceLevels?: PriceLevel[]
  bottles?: number
  tasteProfile?: string | null
  language?: 'en' | 'de-CH'
}

export const useFoodPairing = () => {
  const { t } = useTranslation('common')
  return useMutation({
    mutationFn: async ({ menu, wines, wineTypes = [], priceLevels = [], bottles = 1, tasteProfile = null, language = 'de-CH' }: PairingRequest): Promise<PairingResponse> => {
      Sentry.addBreadcrumb({
        category: 'ai.pairing',
        message: 'Requesting food pairing recommendation',
        level: 'info',
        data: {
          menuLength: menu.length,
          winesCount: wines.length,
          language,
        },
      })

      return await getFoodPairing({
        menu,
        availableWines: wines,
        wineTypes,
        priceLevels,
        bottles,
        tasteProfile,
        language,
      })
    },
    onError: (error: Error) => showMutationError(t, error),
  })
}
