import { useMutation, useQueryClient } from '@tanstack/react-query'
import { notifications } from '@mantine/notifications'
import { useTranslation } from 'react-i18next'
import * as Sentry from '@sentry/react'
import Fuse from 'fuse.js'
import { enrichWineData, enrichWineFromImage, findWineOffer, type OfferImage, type WineOffer } from '../lib/claude'
import { useAddWinery } from './useWineries'
import { useUpdateWine } from './useWines'
import { supabase } from '../lib/supabase'
import { showMutationError } from '../lib/mutationError'
import type { Database, Json } from '../types/database'

type Wine = Database['public']['Tables']['wines']['Row']

/**
 * Second step of every enrichment: price and picture from the web. The facts found
 * in the first step are worth keeping even if this one fails, so it never throws.
 */
async function findOfferQuietly(request: Parameters<typeof findWineOffer>[0]): Promise<WineOffer> {
  try {
    return await findWineOffer(request)
  } catch (error) {
    Sentry.captureException(error, { level: 'warning', tags: { source: 'wine-enrichment', op: 'find-offer' } })
    return { offer: null, image: null }
  }
}

interface EnrichmentResult {
  fieldsUpdated: string[]
  wineryCreated: boolean
  noChanges?: boolean
  /** Picture found on the web for a wine without one, for the user to confirm. */
  image?: OfferImage | null
}

interface BulkEnrichmentResult {
  total: number
  successful: number
  failed: number
  skipped: number
  errors: Array<{ wineName: string; error: string }>
  images: Array<{ wine: Wine; image: OfferImage }>
}

export const useEnrichWine = () => {
  const { t, i18n } = useTranslation(['wines'])
  const queryClient = useQueryClient()
  const addWinery = useAddWinery()
  const updateWine = useUpdateWine()

  return useMutation({
    mutationFn: async ({ wine }: { wine: Wine }): Promise<EnrichmentResult> => {
      return Sentry.startSpan(
        {
          name: 'wine.enrichment',
          op: 'ai.enrichment',
          attributes: {
            'wine.id': wine.id,
            'wine.name': wine.name,
          },
        },
        async (span) => {
          Sentry.addBreadcrumb({
            category: 'ai.enrichment',
            message: 'Starting wine enrichment',
            level: 'info',
            data: { wineId: wine.id, wineName: wine.name },
          })

          // Pre-flight check: Validate at least one field is empty
          const needsGrapes = !wine.grapes || wine.grapes.length === 0
          const needsVintage = wine.vintage === null
          const needsDrinkWindow =
            wine.drink_from_years === null || wine.drink_window_years === null
          const needsWinery = wine.winery_id === null
          const needsPrice = wine.price === null
          const needsFoodPairings = !wine.food_pairings || wine.food_pairings.trim().length === 0
          const needsWineType = wine.wine_type === null

          if (!needsGrapes && !needsVintage && !needsDrinkWindow && !needsWinery && !needsPrice && !needsFoodPairings && !needsWineType) {
            return { fieldsUpdated: [], wineryCreated: false, noChanges: true }
          }

          // Fetch existing wineries for AI matching
          const { data: existingWineries } = await supabase
            .from('wineries')
            .select('id, name, country_code')
            .order('name', { ascending: true })

          // Filter wineries with valid country codes
          const validWineries = (existingWineries || []).filter(
            (w): w is { id: string; name: string; country_code: string } =>
              w.country_code !== null
          )

          // Call AI enrichment
          // (AI errors are tracked in claude.ts)
          const { enrichmentData, error } = await enrichWineData(
            wine.name,
            wine.vintage
          )

          if (error || !enrichmentData) {
            const err = new Error(error || t('wines:enrichment.errors.noData'))
            Sentry.captureException(err, {
              tags: {
                errorType: 'ai_enrichment',
                operation: 'enrichWine',
              },
              contexts: {
                wine: {
                  id: wine.id,
                  name: wine.name,
                  vintage: wine.vintage,
                },
              },
            })
            throw err
          }

          // Show low confidence warning
          if (enrichmentData.confidence === 'low') {
            notifications.show({
              title: t('wines:enrichment.lowConfidence.title'),
              message: t('wines:enrichment.lowConfidence.message'),
              color: 'yellow',
              autoClose: 8000,
            })
          }

          // Prepare update data
          const updateData: Partial<Wine> = {}
          const fieldsUpdated: string[] = []
          let wineryCreated = false

          // Update grapes if needed
          if (
            needsGrapes &&
            enrichmentData.grapes &&
            enrichmentData.grapes.length > 0
          ) {
            updateData.grapes = enrichmentData.grapes
            fieldsUpdated.push(t('wines:form.labels.grapeVarieties'))
          }

          // Update wine type if needed
          if (needsWineType && enrichmentData.wineType) {
            updateData.wine_type = enrichmentData.wineType
            fieldsUpdated.push(t('wines:form.labels.wineType'))
          }

          // Update vintage if needed
          if (needsVintage && enrichmentData.vintage) {
            updateData.vintage = enrichmentData.vintage
            fieldsUpdated.push(t('wines:form.labels.vintage'))
          }

          // Update drinking window if needed
          if (needsDrinkWindow && enrichmentData.aging) {
            updateData.drink_from_years = enrichmentData.aging.drinkFromYears
            updateData.drink_window_years = enrichmentData.aging.drinkWindowYears
            fieldsUpdated.push(t('wines:form.sections.drinkingWindow'))
          }

          // Update food pairings if needed
          if (needsFoodPairings && enrichmentData.foodPairings) {
            updateData.food_pairings = enrichmentData.foodPairings
            fieldsUpdated.push(t('wines:form.labels.foodPairings'))
          }

          // Handle winery matching and creation
          if (needsWinery && enrichmentData.winery) {
            const { name, countryCode } = enrichmentData.winery

            // Initialize Fuse for fuzzy searching
            const fuse = new Fuse(validWineries, {
              keys: ['name'],
              threshold: 0.3, // Match logic: lower is stricter. 0.3 handles "Château" vs "Chateau" well
              includeScore: true
            })

            const searchResults = fuse.search(name)
            const bestMatch = searchResults.length > 0 ? searchResults[0].item : null

            // Log matching result for debugging
            if (searchResults.length > 0) {
              Sentry.addBreadcrumb({
                category: 'ai.enrichment',
                message: 'Fuzzy matched winery',
                level: 'info',
                data: {
                  aiName: name,
                  matchedName: bestMatch?.name,
                  score: searchResults[0].score
                }
              })
            }

            if (bestMatch) {
              // Found a fuzzy match - use the existing winery
              updateData.winery_id = bestMatch.id
              fieldsUpdated.push(t('wines:form.labels.winery'))
            } else {
              // No match found - create new winery
              try {
                const newWinery = await addWinery.mutateAsync({
                  name,
                  country_code: countryCode,
                })
                updateData.winery_id = newWinery.id
                fieldsUpdated.push(t('wines:form.labels.winery'))
                wineryCreated = true
              } catch (error) {
                // If winery creation fails, continue without it
                Sentry.captureException(error, { level: "warning", tags: { source: "wine-enrichment", op: "create-winery" } })
              }
            }
          }

          const { offer, image } =
            needsPrice || !wine.photo_url
              ? await findOfferQuietly({
                  wineName: wine.name,
                  vintage: updateData.vintage ?? wine.vintage,
                  wineryName:
                    validWineries.find((w) => w.id === (updateData.winery_id ?? wine.winery_id))?.name ??
                    enrichmentData.winery?.name ??
                    null,
                  bottleSize: wine.bottle_size,
                  wantImage: !wine.photo_url,
                  language: i18n.language as 'en' | 'de-CH',
                })
              : { offer: null, image: null }

          if (needsPrice && offer) {
            updateData.price = offer.price
            updateData.price_source = offer.source as unknown as Json
            fieldsUpdated.push(t('wines:form.labels.pricePerBottle'))
          }

          // Check if any fields were actually updated
          if (fieldsUpdated.length === 0) {
            span.setStatus({ code: 1, message: 'ok' })
            return { fieldsUpdated: [], wineryCreated, noChanges: true, image }
          }

          // Update the wine (errors tracked in updateWine hook)
          await updateWine.mutateAsync({
            id: wine.id,
            ...updateData,
          })

          span.setAttribute('enrichment.fields_updated', fieldsUpdated.length)
          span.setAttribute('enrichment.winery_created', wineryCreated)
          span.setStatus({ code: 1, message: 'ok' })

          return { fieldsUpdated, wineryCreated, image }
        }
      )
    },
    onSuccess: ({ fieldsUpdated, wineryCreated, noChanges, image }) => {
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['wineries'] })

      // With a picture to confirm, something was found after all.
      if (noChanges && image) return

      if (noChanges) {
        notifications.show({
          title: t('wines:enrichment.noChanges.title'),
          message: t('wines:enrichment.noChanges.message'),
          color: 'blue',
          autoClose: 5000,
        })
        return
      }

      Sentry.addBreadcrumb({
        category: 'ai.enrichment',
        message: 'Wine enrichment completed successfully',
        level: 'info',
        data: {
          fieldsUpdated: fieldsUpdated.length,
          wineryCreated,
        },
      })

      notifications.show({
        title: t('wines:enrichment.success.title'),
        message: t('wines:enrichment.success.message', {
          count: fieldsUpdated.length,
          fields: fieldsUpdated.join(', '),
        }),
        color: 'green',
        autoClose: 5000,
      })

      if (wineryCreated) {
        notifications.show({
          title: t('wines:enrichment.wineryCreated.title'),
          message: t('wines:enrichment.wineryCreated.message'),
          color: 'blue',
          autoClose: 5000,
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

export const useIdentifyWineByName = () => {
  const { t, i18n } = useTranslation(['wines'])
  const addWinery = useAddWinery()

  return useMutation({
    mutationFn: async ({ name }: { name: string }) => {
      return Sentry.startSpan(
        {
          name: 'wine.identifyByName',
          op: 'ai.enrichment',
          attributes: { 'wine.name': name },
        },
        async (span) => {
          Sentry.addBreadcrumb({
            category: 'ai.enrichment',
            message: 'Identifying wine by name',
            level: 'info',
            data: { name },
          })

          const { data: existingWineries } = await supabase
            .from('wineries')
            .select('id, name, country_code')
            .order('name', { ascending: true })

          const validWineries = (existingWineries || []).filter(
            (w): w is { id: string; name: string; country_code: string } => w.country_code !== null,
          )

          const { enrichmentData, error } = await enrichWineData(name)

          if (error || !enrichmentData) {
            const err = new Error(error || t('wines:enrichment.errors.noData'))
            Sentry.captureException(err)
            throw err
          }

          if (enrichmentData.winery && enrichmentData.winery.name) {
            const { name: wineryName, countryCode } = enrichmentData.winery
            const fuse = new Fuse(validWineries, {
              keys: ['name'],
              threshold: 0.3,
              includeScore: true,
            })
            const searchResults = fuse.search(wineryName)
            if (searchResults.length > 0) {
              enrichmentData.winery.matchedExistingId = searchResults[0].item.id
            } else {
              try {
                const newWinery = await addWinery.mutateAsync({ name: wineryName, country_code: countryCode })
                enrichmentData.winery.matchedExistingId = newWinery.id
              } catch (e) {
                Sentry.captureException(e, {
                  level: 'warning',
                  tags: { source: 'wine-identify-by-name', op: 'create-winery' },
                })
              }
            }
          }

          if (enrichmentData.confidence === 'low') {
            notifications.show({
              title: t('wines:enrichment.lowConfidence.title'),
              message: t('wines:enrichment.lowConfidence.message'),
              color: 'yellow',
              autoClose: 8000,
            })
          }

          const found = await findOfferQuietly({
            wineName: enrichmentData.name ?? name,
            vintage: enrichmentData.vintage ?? null,
            wineryName: enrichmentData.winery?.name ?? null,
            bottleSize: '75cl',
            wantImage: true,
            language: i18n.language as 'en' | 'de-CH',
          })

          span.setStatus({ code: 1, message: 'ok' })
          return { ...enrichmentData, ...found }
        },
      )
    },
    onSuccess: (data) => {
      notifications.show({
        title: t('wines:enrichment.success.title'),
        message: t('wines:enrichment.successIdentified', { name: data.name }),
        color: 'green',
        autoClose: 5000,
      })
    },
    onError: (error) =>
      showMutationError(t, error, {
        title: t('wines:enrichment.errors.title'),
        hook: 'useIdentifyWineByName',
      }),
  })
}

export const useEnrichWineFromImage = () => {
  const { t, i18n } = useTranslation(['wines'])
  const addWinery = useAddWinery()

  return useMutation({
    mutationFn: async ({ file }: { file: File }) => {
      return Sentry.startSpan(
        {
          name: 'wine.enrichmentFromImage',
          op: 'ai.enrichment',
          attributes: {
            'file.size': file.size,
            'file.type': file.type,
          },
        },
        async (span) => {
          Sentry.addBreadcrumb({
            category: 'ai.enrichment',
            message: 'Starting wine enrichment from image',
            level: 'info',
            data: { fileSize: file.size, fileType: file.type },
          })

          // Fetch existing wineries for AI matching
          const { data: existingWineries } = await supabase
            .from('wineries')
            .select('id, name, country_code')
            .order('name', { ascending: true })

          // Filter wineries with valid country codes
          const validWineries = (existingWineries || []).filter(
            (w): w is { id: string; name: string; country_code: string } =>
              w.country_code !== null
          )

          const { enrichmentData, error } = await enrichWineFromImage(
            file
          )

          if (error || !enrichmentData) {
            const err = new Error(error || t('wines:enrichment.errors.noData'))
            Sentry.captureException(err)
            throw err
          }

          // Perform winery matching if we have a winery component
          if (enrichmentData.winery && enrichmentData.winery.name) {
            const { name, countryCode } = enrichmentData.winery

            // Initialize Fuse for fuzzy searching
            const fuse = new Fuse(validWineries, {
              keys: ['name'],
              threshold: 0.3,
              includeScore: true
            })

            const searchResults = fuse.search(name)

            if (searchResults.length > 0) {
              const bestMatch = searchResults[0].item
              // Inject the matched ID into the response
              enrichmentData.winery.matchedExistingId = bestMatch.id

              Sentry.addBreadcrumb({
                category: 'ai.enrichment',
                message: 'Fuzzy matched winery from image',
                level: 'info',
                data: {
                  aiName: name,
                  matchedName: bestMatch.name,
                  score: searchResults[0].score
                }
              })
            } else {
              // No match found - create new winery
              try {
                const newWinery = await addWinery.mutateAsync({
                  name,
                  country_code: countryCode,
                })
                enrichmentData.winery.matchedExistingId = newWinery.id

                Sentry.addBreadcrumb({
                  category: 'ai.enrichment',
                  message: 'Created new winery from image enrichment',
                  level: 'info',
                  data: {
                    wineryName: name,
                    wineryId: newWinery.id
                  }
                })
              } catch (error) {
                // If winery creation fails, continue without it
                Sentry.captureException(error, { level: "warning", tags: { source: "wine-enrichment", op: "create-winery" } })
              }
            }
          }

          if (enrichmentData.confidence === 'low') {
            notifications.show({
              title: t('wines:enrichment.lowConfidence.title'),
              message: t('wines:enrichment.lowConfidence.message'),
              color: 'yellow',
              autoClose: 8000,
            })
          }

          const { offer } = enrichmentData.name
            ? await findOfferQuietly({
                wineName: enrichmentData.name,
                vintage: enrichmentData.vintage ?? null,
                wineryName: enrichmentData.winery?.name ?? null,
                bottleSize: '75cl',
                wantImage: false,
                language: i18n.language as 'en' | 'de-CH',
              })
            : { offer: null }

          span.setStatus({ code: 1, message: 'ok' })
          return { ...enrichmentData, offer }
        }
      )
    },
    onSuccess: (data) => {
      notifications.show({
        title: t('wines:enrichment.success.title'),
        message: t('wines:enrichment.successIdentified', { name: data.name }),
        color: 'green',
        autoClose: 5000,
      })
    },
    onError: (error) =>
      showMutationError(t, error, {
        title: t('wines:enrichment.errors.title'),
        hook: 'useEnrichWineFromImage',
      }),
  })
}

export const useBulkEnrichWines = () => {
  const { t, i18n } = useTranslation(['wines'])
  const queryClient = useQueryClient()
  const addWinery = useAddWinery()
  const updateWine = useUpdateWine()

  return useMutation({
    mutationFn: async ({
      wines,
      onProgress
    }: {
      wines: Wine[]
      onProgress?: (current: number, total: number) => void
    }): Promise<BulkEnrichmentResult> => {
      return Sentry.startSpan(
        {
          name: 'wine.bulkEnrichment',
          op: 'ai.bulk_enrichment',
          attributes: {
            'wine.count': wines.length,
          },
        },
        async (span) => {
          Sentry.addBreadcrumb({
            category: 'ai.enrichment',
            message: 'Starting bulk wine enrichment',
            level: 'info',
            data: { wineCount: wines.length },
          })

          const result: BulkEnrichmentResult = {
            total: wines.length,
            successful: 0,
            failed: 0,
            skipped: 0,
            errors: [],
            images: [],
          }

          // Fetch existing wineries once for all enrichments
          const { data: existingWineries } = await supabase
            .from('wineries')
            .select('id, name, country_code')
            .order('name', { ascending: true })

          const validWineries = (existingWineries || []).filter(
            (w): w is { id: string; name: string; country_code: string } =>
              w.country_code !== null
          )

          // Process wines sequentially to avoid rate limits
          for (let i = 0; i < wines.length; i++) {
            const wine = wines[i]

            // Report progress
            onProgress?.(i, wines.length)

            await Sentry.startSpan(
              {
                name: 'wine.enrichSingle',
                op: 'ai.enrichment',
                attributes: {
                  'wine.index': i,
                  'wine.name': wine.name,
                },
              },
              async () => {
                try {
                  // Check if wine needs enrichment
                  const needsGrapes = !wine.grapes || wine.grapes.length === 0
                  const needsVintage = wine.vintage === null
                  const needsDrinkWindow =
                    wine.drink_from_years === null || wine.drink_window_years === null
                  const needsWinery = wine.winery_id === null
                  const needsPrice = wine.price === null
                  const needsFoodPairings = !wine.food_pairings || wine.food_pairings.trim().length === 0
                  const needsWineType = wine.wine_type === null

                  if (!needsGrapes && !needsVintage && !needsDrinkWindow && !needsWinery && !needsPrice && !needsFoodPairings && !needsWineType) {
                    result.skipped++
                    return
                  }

                  // Call AI enrichment
                  const { enrichmentData, error } = await enrichWineData(
                    wine.name,
                    wine.vintage
                  )

                  if (error || !enrichmentData) {
                    result.failed++
                    result.errors.push({
                      wineName: wine.name,
                      error: error || t('wines:enrichment.errors.noData'),
                    })
                    return
                  }

                  // Prepare update data
                  const updateData: Partial<Wine> = {}

                  // Update grapes if needed
                  if (
                    needsGrapes &&
                    enrichmentData.grapes &&
                    enrichmentData.grapes.length > 0
                  ) {
                    updateData.grapes = enrichmentData.grapes
                  }

                  // Update wine type if needed
                  if (needsWineType && enrichmentData.wineType) {
                    updateData.wine_type = enrichmentData.wineType
                  }

                  // Update vintage if needed
                  if (needsVintage && enrichmentData.vintage) {
                    updateData.vintage = enrichmentData.vintage
                  }

                  // Update drinking window if needed
                  if (needsDrinkWindow && enrichmentData.aging) {
                    updateData.drink_from_years = enrichmentData.aging.drinkFromYears
                    updateData.drink_window_years = enrichmentData.aging.drinkWindowYears
                  }

                  // Update food pairings if needed
                  if (needsFoodPairings && enrichmentData.foodPairings) {
                    updateData.food_pairings = enrichmentData.foodPairings
                  }

                  // Handle winery matching and creation
                  if (needsWinery && enrichmentData.winery) {
                    const { name, countryCode } = enrichmentData.winery

                    // Initialize Fuse for fuzzy searching
                    const fuse = new Fuse(validWineries, {
                      keys: ['name'],
                      threshold: 0.3,
                      includeScore: true
                    })

                    const searchResults = fuse.search(name)
                    const bestMatch = searchResults.length > 0 ? searchResults[0].item : null

                    if (bestMatch) {
                      updateData.winery_id = bestMatch.id
                    } else {
                      try {
                        const newWinery = await addWinery.mutateAsync({
                          name,
                          country_code: countryCode,
                        })
                        updateData.winery_id = newWinery.id
                        // Add to validWineries for future iterations
                        if (newWinery.country_code) {
                          validWineries.push({
                            id: newWinery.id,
                            name: newWinery.name,
                            country_code: newWinery.country_code,
                          })
                        }
                      } catch (error) {
                        Sentry.captureException(error, { level: "warning", tags: { source: "wine-enrichment", op: "create-winery" } })
                      }
                    }
                  }

                  const { offer, image } =
                    needsPrice || !wine.photo_url
                      ? await findOfferQuietly({
                          wineName: wine.name,
                          vintage: updateData.vintage ?? wine.vintage,
                          wineryName:
                            validWineries.find((w) => w.id === (updateData.winery_id ?? wine.winery_id))?.name ??
                            enrichmentData.winery?.name ??
                            null,
                          bottleSize: wine.bottle_size,
                          wantImage: !wine.photo_url,
                          language: i18n.language as 'en' | 'de-CH',
                        })
                      : { offer: null, image: null }

                  if (needsPrice && offer) {
                    updateData.price = offer.price
                    updateData.price_source = offer.source as unknown as Json
                  }
                  if (image) result.images.push({ wine, image })

                  // Only update if we have changes
                  if (Object.keys(updateData).length > 0) {
                    await updateWine.mutateAsync({
                      id: wine.id,
                      ...updateData,
                    })
                    result.successful++
                  } else {
                    result.skipped++
                  }
                } catch (error) {
                  result.failed++
                  result.errors.push({
                    wineName: wine.name,
                    error: error instanceof Error ? error.message : String(error),
                  })
                }
              }
            )

            // Add a small delay between requests to avoid rate limits
            await new Promise((resolve) => setTimeout(resolve, 1000))
          }

          // Report final progress
          onProgress?.(wines.length, wines.length)

          span.setAttribute('wine.successful', result.successful)
          span.setAttribute('wine.failed', result.failed)
          span.setAttribute('wine.skipped', result.skipped)
          span.setStatus({ code: 1, message: 'ok' })

          return result
        }
      )
    },
    onSuccess: (result) => {
      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: ['wines'] })
      queryClient.invalidateQueries({ queryKey: ['wineries'] })

      Sentry.addBreadcrumb({
        category: 'ai.enrichment',
        message: 'Bulk wine enrichment completed',
        level: 'info',
        data: {
          total: result.total,
          successful: result.successful,
          failed: result.failed,
          skipped: result.skipped,
        },
      })

      // Show summary notification
      if (result.successful > 0) {
        notifications.show({
          title: t('wines:bulkEnrichment.success.title'),
          message: t('wines:bulkEnrichment.success.message', {
            count: result.successful,
            total: result.total,
          }),
          color: 'green',
          autoClose: 5000,
        })
      }

      if (result.failed > 0) {
        notifications.show({
          title: t('wines:bulkEnrichment.partialFailure.title'),
          message: t('wines:bulkEnrichment.partialFailure.message', {
            count: result.failed,
          }),
          color: 'yellow',
          autoClose: 8000,
        })
      }

      if (result.successful === 0 && result.failed === 0) {
        notifications.show({
          title: t('wines:bulkEnrichment.noChanges.title'),
          message: t('wines:bulkEnrichment.noChanges.message'),
          color: 'blue',
          autoClose: 5000,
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
