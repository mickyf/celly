import { createFileRoute, Navigate, useNavigate } from '@tanstack/react-router'
import { AuthSplash } from '../../components/AuthSplash'
import type { User } from '@supabase/supabase-js'
import { Container, Title, Text, Button, Stack, Group, SimpleGrid, Modal, Progress, ActionIcon, Badge, CloseButton } from '@mantine/core'
import { IconPlus, IconSparkles, IconBottle, IconFileImport } from '@tabler/icons-react'
import { supabase } from '../../lib/supabase'
import { useEffect, useState, useMemo } from 'react'
import { useWines, useDeleteWine } from '../../hooks/useWines'
import { useWineries } from '../../hooks/useWineries'
import { useStockMovements } from '../../hooks/useStockMovements'
import { useBulkEnrichWines } from '../../hooks/useWineEnrichment'
import { WineCard } from '../../components/WineCard'
import { EmptyState } from '../../components/EmptyState'
import { WineGridSkeleton } from '../../components/skeletons'
import { WineFilters, type WineFilterValues } from '../../components/WineFilters'
import {
  DEFAULT_WINE_FILTERS,
  applyWineFilters,
  countActiveWineFilters,
  wineNeedsEnrichment,
} from '../../lib/wineFilters'
import { WineOfferModal } from '../../components/WineOfferModal'
import type { OfferImage } from '../../lib/claude'
import type { Tables } from '../../types/database'
import { useDisclosure } from '@mantine/hooks'
import { useTranslation } from 'react-i18next'
import { isWineType } from '../../constants/wineTypes'

type Wine = Tables<'wines'>
type WineSearchParams = Partial<WineFilterValues> & { importBatchId?: string }

export const Route = createFileRoute('/wines/')({
  component: WineList,
  validateSearch: (search: Record<string, unknown>): WineSearchParams => {
    const validated: WineSearchParams = {}

    if (typeof search.search === 'string' && search.search) {
      validated.search = search.search
    }
    if (typeof search.winery === 'string') {
      validated.winery = search.winery
    }
    if (Array.isArray(search.grapes) && search.grapes.length > 0) {
      validated.grapes = search.grapes.filter((g): g is string => typeof g === 'string')
    }
    if (Array.isArray(search.wineTypes) && search.wineTypes.length > 0) {
      validated.wineTypes = search.wineTypes.filter(isWineType)
    }
    if (Array.isArray(search.bottleSizes) && search.bottleSizes.length > 0) {
      validated.bottleSizes = search.bottleSizes.filter((s): s is string => typeof s === 'string')
    }
    if (typeof search.vintageMin === 'number') {
      validated.vintageMin = search.vintageMin
    }
    if (typeof search.vintageMax === 'number') {
      validated.vintageMax = search.vintageMax
    }
    if (typeof search.priceMin === 'number') {
      validated.priceMin = search.priceMin
    }
    if (typeof search.priceMax === 'number') {
      validated.priceMax = search.priceMax
    }
    if (['ready', 'future', 'past'].includes(search.drinkingWindow as string)) {
      validated.drinkingWindow = search.drinkingWindow as WineFilterValues['drinkingWindow']
    }
    if (['complete', 'incomplete'].includes(search.dataCompleteness as string)) {
      validated.dataCompleteness = search.dataCompleteness as WineFilterValues['dataCompleteness']
    }
    if (['all', 'available', 'drunken'].includes(search.wineState as string)) {
      validated.wineState = search.wineState as WineFilterValues['wineState']
    }
    if (typeof search.importBatchId === 'string' && search.importBatchId) {
      validated.importBatchId = search.importBatchId
    }

    return validated
  },
})

function WineList() {
  const { t } = useTranslation(['wines', 'common'])
  const navigate = useNavigate()
  const search = Route.useSearch()
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const { data: wines, isLoading } = useWines()
  const { data: wineries } = useWineries()
  const { data: allStockMovements } = useStockMovements()
  const deleteWine = useDeleteWine()
  const bulkEnrich = useBulkEnrichWines()
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [deleteOpened, deleteHandlers] = useDisclosure(false)
  const [enrichModalOpened, { open: openEnrichModal, close: closeEnrichModal }] = useDisclosure(false)
  // Pictures found during bulk enrichment, confirmed one after the other.
  const [imagesToReview, setImagesToReview] = useState<Array<{ wine: Wine; image: OfferImage }>>([])
  const [enrichProgress, setEnrichProgress] = useState({ current: 0, total: 0 })

  // Create normalized data maps for performance optimization
  const wineryMap = useMemo(() => {
    if (!wineries) return new Map()
    return new Map(wineries.map(w => [w.id, w]))
  }, [wineries])

  const recentStockMovementMap = useMemo(() => {
    if (!allStockMovements) return new Map()
    const map = new Map()

    // Stock movements are already sorted by movement_date DESC
    // First occurrence per wine_id is the most recent
    for (const movement of allStockMovements) {
      if (!map.has(movement.wine_id)) {
        map.set(movement.wine_id, movement)
      }
    }
    return map
  }, [allStockMovements])

  const filters: WineFilterValues = useMemo(
    () => ({ ...DEFAULT_WINE_FILTERS, ...search }),
    [search],
  )

  // Update filters by navigating with new search params
  const setFilters = (newFilters: WineFilterValues) => {
    // Only include non-default values in URL to keep it clean
    const searchParams: WineSearchParams = {}

    if (newFilters.search) searchParams.search = newFilters.search
    if (newFilters.winery) searchParams.winery = newFilters.winery
    if (newFilters.grapes.length > 0) searchParams.grapes = newFilters.grapes
    if (newFilters.wineTypes.length > 0) searchParams.wineTypes = newFilters.wineTypes
    if (newFilters.bottleSizes.length > 0) searchParams.bottleSizes = newFilters.bottleSizes
    if (newFilters.vintageMin !== null) searchParams.vintageMin = newFilters.vintageMin
    if (newFilters.vintageMax !== null) searchParams.vintageMax = newFilters.vintageMax
    if (newFilters.priceMin !== null) searchParams.priceMin = newFilters.priceMin
    if (newFilters.priceMax !== null) searchParams.priceMax = newFilters.priceMax
    if (newFilters.drinkingWindow !== 'all') searchParams.drinkingWindow = newFilters.drinkingWindow
    if (newFilters.dataCompleteness !== 'all') searchParams.dataCompleteness = newFilters.dataCompleteness
    if (newFilters.wineState !== 'available') searchParams.wineState = newFilters.wineState
    // Preserve the batch chip when other filters change.
    if (search.importBatchId) searchParams.importBatchId = search.importBatchId

    navigate({
      to: '/wines',
      search: searchParams,
      replace: true,
    })
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      setAuthLoading(false)
    })
  }, [])

  const restockedWineIdsInBatch = useMemo(() => {
    if (!search.importBatchId || !allStockMovements) return null
    const ids = new Set<string>()
    for (const m of allStockMovements) {
      if (m.import_batch_id === search.importBatchId) ids.add(m.wine_id)
    }
    return ids
  }, [search.importBatchId, allStockMovements])

  const filteredWines = useMemo(() => {
    if (!wines) return []
    let result = applyWineFilters(wines, wineries, filters)
    if (search.importBatchId) {
      result = result.filter(
        (w) =>
          w.import_batch_id === search.importBatchId ||
          restockedWineIdsInBatch?.has(w.id),
      )
    }
    return result
  }, [wines, wineries, filters, search.importBatchId, restockedWineIdsInBatch])

  const activeFilterCount = useMemo(() => countActiveWineFilters(filters), [filters])

  const batchChipDate = useMemo(() => {
    if (!search.importBatchId || !wines) return null
    const inBatch = wines.find((w) => w.import_batch_id === search.importBatchId)
    if (inBatch?.created_at) return inBatch.created_at
    if (allStockMovements) {
      const m = allStockMovements.find((mv) => mv.import_batch_id === search.importBatchId)
      return m?.movement_date ?? null
    }
    return null
  }, [search.importBatchId, wines, allStockMovements])

  const handleClearBatch = () => {
    const next: WineSearchParams = { ...search }
    delete next.importBatchId
    navigate({ to: '/wines', search: next, replace: true })
  }

  const handleDelete = (id: string) => {
    setDeleteId(id)
    deleteHandlers.open()
  }

  const confirmDelete = () => {
    if (deleteId) {
      deleteWine.mutate(deleteId)
      deleteHandlers.close()
      setDeleteId(null)
    }
  }

  const handleBulkEnrich = () => {
    if (!wines) return

    const winesToEnrich = wines.filter(wineNeedsEnrichment)

    if (winesToEnrich.length === 0) {
      return
    }

    // Open progress modal and start enrichment
    setEnrichProgress({ current: 0, total: winesToEnrich.length })
    openEnrichModal()

    bulkEnrich.mutate(
      {
        wines: winesToEnrich,
        onProgress: (current, total) => {
          setEnrichProgress({ current, total })
        },
      },
      { onSuccess: ({ images }) => setImagesToReview(images) },
    )
  }

  // Close modal when enrichment is done
  useEffect(() => {
    if (!bulkEnrich.isPending && enrichModalOpened) {
      // Small delay to show completion before closing
      const timer = setTimeout(() => {
        closeEnrichModal()
      }, 1000)
      return () => clearTimeout(timer)
    }
  }, [bulkEnrich.isPending, enrichModalOpened, closeEnrichModal])

  const winesNeedingEnrichment = useMemo(
    () => (wines ? wines.filter(wineNeedsEnrichment).length : 0),
    [wines],
  )

  if (authLoading) {
    return <AuthSplash />
  }

  if (!user) {
    return <Navigate to="/login" />
  }

  return (
    <>
      <Container size="lg">
        <Stack gap="xl">
          <Group justify="space-between">
            <div>
              <Title order={1}>{t('wines:list.title')}</Title>
              <Text c="dimmed" size="lg">
                {t('wines:list.subtitle')}
              </Text>
            </div>
            <Group gap="xs">
              {wines && wines.length > 0 && winesNeedingEnrichment > 0 && (
                <>
                  <Button
                    leftSection={<IconSparkles size={20} />}
                    onClick={handleBulkEnrich}
                    loading={bulkEnrich.isPending}
                    variant="light"
                    color="grape"
                    visibleFrom="sm"
                  >
                    {t('wines:bulkEnrichment.button', { count: winesNeedingEnrichment })}
                  </Button>
                  <ActionIcon
                    size="lg"
                    variant="light"
                    color="grape"
                    onClick={handleBulkEnrich}
                    loading={bulkEnrich.isPending}
                    hiddenFrom="sm"
                    aria-label={t('wines:bulkEnrichment.button', { count: winesNeedingEnrichment })}
                  >
                    <IconSparkles size={20} />
                  </ActionIcon>
                </>
              )}
              <Button
                leftSection={<IconFileImport size={20} />}
                onClick={() => navigate({ to: '/wines/import' })}
                variant="default"
                visibleFrom="sm"
              >
                {t('wines:list.importButton')}
              </Button>
              <ActionIcon
                size="lg"
                variant="default"
                onClick={() => navigate({ to: '/wines/import' })}
                hiddenFrom="sm"
                aria-label={t('wines:list.importButton')}
              >
                <IconFileImport size={20} />
              </ActionIcon>
              <Button
                leftSection={<IconPlus size={20} />}
                onClick={() => navigate({ to: '/wines/add' })}
                visibleFrom="sm"
              >
                {t('wines:list.addButton')}
              </Button>
              <ActionIcon
                size="lg"
                variant="filled"
                onClick={() => navigate({ to: '/wines/add' })}
                hiddenFrom="sm"
                aria-label={t('wines:list.addButton')}
              >
                <IconPlus size={20} />
              </ActionIcon>
            </Group>
          </Group>

          {isLoading ? (
            <WineGridSkeleton />
          ) : wines && wines.length > 0 ? (
            <>
              <WineFilters
                wines={wines}
                filters={filters}
                onFiltersChange={setFilters}
                activeFilterCount={activeFilterCount}
              />

              {search.importBatchId && (
                <Group>
                  <Badge
                    size="lg"
                    color="grape"
                    variant="light"
                    rightSection={
                      <CloseButton
                        size="xs"
                        onClick={handleClearBatch}
                        aria-label={t('common:buttons.clear', { defaultValue: 'Clear' })}
                      />
                    }
                  >
                    {t('wines:import.batchBadge', {
                      date: batchChipDate
                        ? new Date(batchChipDate).toLocaleDateString()
                        : '',
                      count: filteredWines.length,
                    })}
                  </Badge>
                </Group>
              )}

              {filteredWines.length > 0 ? (
                <>
                  <Text size="sm" c="dimmed">
                    {wines.length === 1
                      ? t('wines:list.showingCountSingle', { filtered: filteredWines.length, total: wines.length })
                      : t('wines:list.showingCount', { filtered: filteredWines.length, total: wines.length })
                    }
                  </Text>
                  <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg">
                    {filteredWines.map((wine) => (
                      <WineCard
                        key={wine.id}
                        wine={wine}
                        winery={wine.winery_id ? wineryMap.get(wine.winery_id) : undefined}
                        recentStockMovement={recentStockMovementMap.get(wine.id)}
                        onView={() => navigate({ to: '/wines/$id', params: { id: wine.id } })}
                        onEdit={() => navigate({ to: '/wines/$id/edit', params: { id: wine.id } })}
                        onDelete={handleDelete}
                      />
                    ))}
                  </SimpleGrid>
                </>
              ) : (
                <Text c="dimmed" ta="center" py="xl">
                  {t('wines:list.noResults')}
                </Text>
              )}
            </>
          ) : (
            <EmptyState
              icon={<IconBottle size={56} stroke={1.2} color="var(--mantine-color-grape-4)" />}
              title={t('wines:list.emptyStateTitle')}
              message={t('wines:list.emptyState')}
              actionLabel={t('wines:list.emptyStateAction')}
              actionLeftSection={<IconPlus size={18} />}
              onAction={() => navigate({ to: '/wines/add' })}
            />
          )}
        </Stack>
      </Container>

      <Modal opened={deleteOpened} onClose={deleteHandlers.close} title={t('common:confirmDelete.title')} centered>
        <Stack>
          <Text>{t('wines:detail.confirmDelete')}</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={deleteHandlers.close}>
              {t('common:confirmDelete.cancel')}
            </Button>
            <Button color="red" onClick={confirmDelete} loading={deleteWine.isPending}>
              {t('common:confirmDelete.delete')}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {!enrichModalOpened && imagesToReview.length > 0 && (
        <WineOfferModal
          key={imagesToReview[0].wine.id}
          wine={imagesToReview[0].wine}
          result={{ offer: null, image: imagesToReview[0].image }}
          imageOnly
          onClose={() => setImagesToReview((rest) => rest.slice(1))}
        />
      )}

      <Modal
        opened={enrichModalOpened}
        onClose={() => {}}
        title={t('wines:bulkEnrichment.progress.title')}
        centered
        closeOnClickOutside={false}
        closeOnEscape={false}
        withCloseButton={false}
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            {t('wines:bulkEnrichment.progress.message', {
              current: enrichProgress.current + 1,
              total: enrichProgress.total,
            })}
          </Text>
          <Progress
            value={enrichProgress.total > 0 ? ((enrichProgress.current + 1) / enrichProgress.total) * 100 : 0}
            size="lg"
            radius="md"
            animated
            color="grape"
          />
          <Text size="xs" c="dimmed" ta="center">
            {t('wines:bulkEnrichment.progress.pleaseWait')}
          </Text>
        </Stack>
      </Modal>
    </>
  )
}
