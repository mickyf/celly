import { useMutation, useQueryClient } from '@tanstack/react-query'
import { notifications } from '@mantine/notifications'
import { useTranslation } from 'react-i18next'
import * as Sentry from '@sentry/react'
import {
  enrichWineData,
  enrichWineFromImage,
  findWineOffer,
  type OfferImage,
  type WineEnrichmentData,
  type WineEnrichmentResponse,
  type WineOffer,
} from '../lib/claude'
import { showMutationError } from '../lib/mutationError'
import { wineNeedsEnrichment } from '../lib/wineFilters'
import type { Json, Tables } from '../types/database'
import { useUpdateWine } from './useWines'
import { loadKnownWineries, useWineryMatch, type KnownWinery } from './useWineryMatch'

type Wine = Tables<'wines'>

/** Pause between wines in bulk enrichment, to stay below the API's rate limit. */
const BULK_DELAY_MS = 1000

const NO_OFFER: WineOffer = { offer: null, image: null }

/**
 * Second step of every enrichment: price and picture from the web. The facts found
 * in the first step are worth keeping even if this one fails, so it never throws.
 */
async function findOfferQuietly(request: Parameters<typeof findWineOffer>[0]): Promise<WineOffer> {
  try {
    return await findWineOffer(request)
  } catch (error) {
    Sentry.captureException(error, {
      level: 'warning',
      tags: { source: 'wine-enrichment', op: 'find-offer' },
    })
    return NO_OFFER
  }
}

/** The facts the wine is still missing. Never replaces anything. */
function missingFacts(wine: Wine, found: WineEnrichmentData): Partial<Wine> {
  const facts: Partial<Wine> = {}
  if (!wine.grapes?.length && found.grapes?.length) facts.grapes = found.grapes
  if (wine.wine_type === null && found.wineType) facts.wine_type = found.wineType
  if (!wine.region && found.region) facts.region = found.region
  if (wine.vintage === null && found.vintage) facts.vintage = found.vintage
  if ((wine.drink_from_years === null || wine.drink_window_years === null) && found.aging) {
    facts.drink_from_years = found.aging.drinkFromYears
    facts.drink_window_years = found.aging.drinkWindowYears
  }
  if (!wine.food_pairings?.trim() && found.foodPairings) facts.food_pairings = found.foodPairings
  return facts
}

/** Labels for the success message; fields without one are part of another. */
const FIELD_LABELS: Partial<Record<keyof Wine, string>> = {
  grapes: 'wines:form.labels.grapeVarieties',
  wine_type: 'wines:form.labels.wineType',
  vintage: 'wines:form.labels.vintage',
  region: 'wines:form.labels.region',
  drink_from_years: 'wines:form.sections.drinkingWindow',
  food_pairings: 'wines:form.labels.foodPairings',
  winery_id: 'wines:form.labels.winery',
  price: 'wines:form.labels.pricePerBottle',
}

interface EnrichmentResult {
  changes: Partial<Wine>
  wineryCreated: boolean
  /** Picture found on the web for a wine without one, for the user to confirm. */
  image: OfferImage | null
}

/** Completes one stored wine; shared by single and bulk enrichment. */
function useCompleteWine() {
  const { t, i18n } = useTranslation('wines')
  const matchWinery = useWineryMatch()
  const updateWine = useUpdateWine()

  return async (
    wine: Wine,
    wineries: KnownWinery[],
    onLowConfidence?: () => void,
  ): Promise<EnrichmentResult> => {
    const found = dataOrThrow(await enrichWineData(wine.name, wine.vintage), t('enrichment.errors.noData'))
    if (found.confidence === 'low') onLowConfidence?.()

    const changes = missingFacts(wine, found)
    const match = wine.winery_id === null && found.winery ? await matchWinery(wineries, found.winery) : null
    if (match) changes.winery_id = match.winery.id

    const { offer, image } =
      wine.price === null || !wine.photo_url
        ? await findOfferQuietly({
            wineName: wine.name,
            vintage: changes.vintage ?? wine.vintage,
            wineryName:
              wineries.find((w) => w.id === (changes.winery_id ?? wine.winery_id))?.name ??
              found.winery?.name ??
              null,
            bottleSize: wine.bottle_size,
            wantImage: !wine.photo_url,
            language: i18n.language as 'en' | 'de-CH',
          })
        : NO_OFFER
    if (wine.price === null && offer) {
      changes.price = offer.price
      changes.price_source = offer.source as unknown as Json
    }

    if (Object.keys(changes).length > 0) await updateWine.mutateAsync({ id: wine.id, ...changes })
    return { changes, wineryCreated: match?.created ?? false, image }
  }
}

function dataOrThrow({ enrichmentData, error }: WineEnrichmentResponse, noData: string): WineEnrichmentData {
  if (error || !enrichmentData) throw new Error(error || noData)
  return enrichmentData
}

function useLowConfidenceWarning() {
  const { t } = useTranslation('wines')
  return () =>
    notifications.show({
      title: t('enrichment.lowConfidence.title'),
      message: t('enrichment.lowConfidence.message'),
      color: 'yellow',
      autoClose: 8000,
    })
}

export const useEnrichWine = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()
  const completeWine = useCompleteWine()
  const warnLowConfidence = useLowConfidenceWarning()

  return useMutation({
    mutationFn: ({ wine }: { wine: Wine }): Promise<EnrichmentResult> =>
      Sentry.startSpan({ name: 'wine.enrichment', op: 'ai.enrichment' }, async () => {
        if (!wineNeedsEnrichment(wine)) return { changes: {}, wineryCreated: false, image: null }
        return completeWine(wine, await loadKnownWineries(), warnLowConfidence)
      }),
    onSuccess: ({ changes, wineryCreated, image }) => {
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['wineries'] })

      const fields = Object.keys(changes).flatMap((field) => {
        const label = FIELD_LABELS[field as keyof Wine]
        return label ? [t(label as never) as string] : []
      })
      if (fields.length > 0) {
        notifications.show({
          title: t('wines:enrichment.success.title'),
          message: t('wines:enrichment.success.message', {
            count: fields.length,
            fields: fields.join(', '),
          }),
          color: 'green',
        })
      } else if (!image) {
        // With a picture to confirm, something was found after all.
        notifications.show({
          title: t('wines:enrichment.noChanges.title'),
          message: t('wines:enrichment.noChanges.message'),
          color: 'blue',
        })
      }

      if (wineryCreated) {
        notifications.show({
          title: t('wines:enrichment.wineryCreated.title'),
          message: t('wines:enrichment.wineryCreated.message'),
          color: 'blue',
        })
      }
    },
    onError: (error) =>
      showMutationError(t, error, {
        title: t('wines:enrichment.errors.title'),
        hook: 'useEnrichWine',
      }),
  })
}

/** What the add form is prefilled with: facts, winery, price and maybe a picture. */
export type IdentifiedWine = WineEnrichmentData & WineOffer

/** Shared by the two ways to add a wine with AI: by name and by photo. */
function useIdentify<TInput>(
  hook: string,
  identify: (input: TInput) => Promise<{ found: WineEnrichmentResponse; name?: string; wantImage: boolean }>,
) {
  const { t, i18n } = useTranslation(['wines'])
  const matchWinery = useWineryMatch()
  const warnLowConfidence = useLowConfidenceWarning()

  return useMutation({
    mutationFn: (input: TInput): Promise<IdentifiedWine> =>
      Sentry.startSpan({ name: `wine.${hook}`, op: 'ai.enrichment' }, async () => {
        const { found, name: typedName, wantImage } = await identify(input)
        const data = dataOrThrow(found, t('wines:enrichment.errors.noData'))

        if (data.winery?.name) {
          const match = await matchWinery(await loadKnownWineries(), data.winery)
          if (match) data.winery.matchedExistingId = match.winery.id
        }
        if (data.confidence === 'low') warnLowConfidence()

        const wineName = data.name ?? typedName
        const offer = wineName
          ? await findOfferQuietly({
              wineName,
              vintage: data.vintage ?? null,
              wineryName: data.winery?.name ?? null,
              bottleSize: '75cl',
              wantImage,
              language: i18n.language as 'en' | 'de-CH',
            })
          : NO_OFFER
        return { ...data, ...offer }
      }),
    onSuccess: (data) =>
      notifications.show({
        title: t('wines:enrichment.success.title'),
        message: t('wines:enrichment.successIdentified', { name: data.name }),
        color: 'green',
      }),
    onError: (error) =>
      showMutationError(t, error, { title: t('wines:enrichment.errors.title'), hook }),
  })
}

export const useIdentifyWineByName = () =>
  useIdentify('useIdentifyWineByName', async ({ name }: { name: string }) => ({
    found: await enrichWineData(name),
    name,
    wantImage: true,
  }))

export const useEnrichWineFromImage = () =>
  useIdentify('useEnrichWineFromImage', async ({ file }: { file: File }) => ({
    found: await enrichWineFromImage(file),
    wantImage: false, // the user has just taken one
  }))

interface BulkEnrichmentResult {
  total: number
  successful: number
  failed: number
  skipped: number
  errors: Array<{ wineName: string; error: string }>
  images: Array<{ wine: Wine; image: OfferImage }>
}

export const useBulkEnrichWines = () => {
  const { t } = useTranslation(['wines'])
  const queryClient = useQueryClient()
  const completeWine = useCompleteWine()

  return useMutation({
    mutationFn: ({
      wines,
      onProgress,
    }: {
      wines: Wine[]
      onProgress?: (current: number, total: number) => void
    }): Promise<BulkEnrichmentResult> =>
      Sentry.startSpan({ name: 'wine.bulkEnrichment', op: 'ai.bulk_enrichment' }, async () => {
        const result: BulkEnrichmentResult = {
          total: wines.length,
          successful: 0,
          failed: 0,
          skipped: 0,
          errors: [],
          images: [],
        }
        // Wineries created on the way are added, so the next wine finds them.
        const wineries = await loadKnownWineries()

        for (const [i, wine] of wines.entries()) {
          onProgress?.(i, wines.length)
          if (!wineNeedsEnrichment(wine)) {
            result.skipped++
            continue
          }
          try {
            const { changes, image } = await completeWine(wine, wineries)
            if (image) result.images.push({ wine, image })
            if (Object.keys(changes).length > 0) result.successful++
            else result.skipped++
          } catch (error) {
            result.failed++
            result.errors.push({
              wineName: wine.name,
              error: error instanceof Error ? error.message : String(error),
            })
          }
          await new Promise((resolve) => setTimeout(resolve, BULK_DELAY_MS))
        }

        onProgress?.(wines.length, wines.length)
        return result
      }),
    onSuccess: ({ total, successful, failed }) => {
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['wineries'] })

      if (successful > 0) {
        notifications.show({
          title: t('wines:bulkEnrichment.success.title'),
          message: t('wines:bulkEnrichment.success.message', { count: successful, total }),
          color: 'green',
        })
      }
      if (failed > 0) {
        notifications.show({
          title: t('wines:bulkEnrichment.partialFailure.title'),
          message: t('wines:bulkEnrichment.partialFailure.message', { count: failed }),
          color: 'yellow',
          autoClose: 8000,
        })
      }
      if (successful === 0 && failed === 0) {
        notifications.show({
          title: t('wines:bulkEnrichment.noChanges.title'),
          message: t('wines:bulkEnrichment.noChanges.message'),
          color: 'blue',
        })
      }
    },
    onError: (error) =>
      showMutationError(t, error, {
        title: t('wines:bulkEnrichment.errors.title'),
        hook: 'useBulkEnrichWines',
      }),
  })
}
