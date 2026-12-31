import { createFileRoute, Link, Navigate, useNavigate } from '@tanstack/react-router'
import type { User } from '@supabase/supabase-js'
import {
  Anchor,
  Container,
  Title,
  Text,
  Stack,
  Group,
  Badge,
  Image,
  Button,
  Loader,
  Center,
  Modal,
  Paper,
  SimpleGrid,
  Select,
  ActionIcon,
} from '@mantine/core'
import {
  IconGlass,
  IconEdit,
  IconTrash,
  IconPlus,
  IconMinus,
  IconSparkles,
  IconCopyPlus,
  IconWorldSearch,
  IconGitMerge,
  IconMapPin,
} from '@tabler/icons-react'
import { supabase } from '../../../lib/supabase'
import { useEffect, useState, useMemo } from 'react'
import { useWine, useDeleteWine, useMergeWines, useWines } from '../../../hooks/useWines'
import { useWinery } from '../../../hooks/useWineries'
import { useWineLocations } from '../../../hooks/useWineLocations'
import {
  useTastingNotes,
  useAddTastingNote,
  useUpdateTastingNote,
  useDeleteTastingNote,
} from '../../../hooks/useTastingNotes'
import {
  useStockMovements,
  useAddStockMovement,
} from '../../../hooks/useStockMovements'
import { useEnrichWine } from '../../../hooks/useWineEnrichment'
import { useFindWineOffer } from '../../../hooks/useWineOffer'
import { PriceSourceButton } from '../../../components/PriceSourceInfo'
import { WineOfferModal } from '../../../components/WineOfferModal'
import type { WineOffer } from '../../../lib/claude'
import { parsePriceSource } from '../../../lib/priceSource'
import { useWinePhotoUrl } from '../../../hooks/useWinePhotoUrl'
import { RouteError } from '../../../components/RouteError'
import { useDisclosure } from '@mantine/hooks'
import { TastingNoteForm, type TastingNoteFormValues } from '../../../components/TastingNoteForm'
import { RateWineModal } from '../../../components/RateWineModal'
import { TastingNoteCard } from '../../../components/TastingNoteCard'
import { StockMovementForm, type StockMovementFormValues } from '../../../components/StockMovementForm'
import { StockMovementHistory } from '../../../components/StockMovementHistory'
import { useTranslation } from 'react-i18next'
import { getCountryByCode } from '../../../constants/countries'
import type { Database } from '../../../types/database'
import { PageHeader } from '../../../components/PageHeader'
import type { BreadcrumbItem } from '../../../components/Breadcrumb'

type TastingNote = Database['public']['Tables']['tasting_notes']['Row']

interface WineDetailSearch {
  from?: string
  wineryId?: string
  wineryName?: string
}

export const Route = createFileRoute('/wines/$id/')({
  component: WineDetail,
  errorComponent: RouteError,
  validateSearch: (search: Record<string, unknown>): WineDetailSearch => {
    return {
      from: typeof search.from === 'string' ? search.from : undefined,
      wineryId: typeof search.wineryId === 'string' ? search.wineryId : undefined,
      wineryName: typeof search.wineryName === 'string' ? search.wineryName : undefined,
    }
  },
})

function WineDetail() {
  const { t, i18n } = useTranslation(['wines', 'common'])
  const { id } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate()
  const [user, setUser] = useState<User | null>(null)
  const [currentYear] = useState(() => new Date().getFullYear())
  const [authLoading, setAuthLoading] = useState(true)
  const { data: wine, isLoading: wineLoading } = useWine(id)
  const { data: signedPhotoUrl } = useWinePhotoUrl(wine?.photo_url)
  const { data: winery } = useWinery(wine?.winery_id || '')
  const { data: tastingNotes, isLoading: notesLoading } = useTastingNotes(id)
  const { data: locations } = useWineLocations(id)
  const { data: stockMovements, isLoading: movementsLoading } = useStockMovements(id)
  const { data: allWines } = useWines()
  const deleteWine = useDeleteWine()
  const mergeWines = useMergeWines()
  const addNoteMutation = useAddTastingNote()
  const updateNote = useUpdateTastingNote()
  const deleteNote = useDeleteTastingNote()
  const addStockMovement = useAddStockMovement()
  const enrichWine = useEnrichWine()
  const findOffer = useFindWineOffer()
  const [found, setFound] = useState<{ result: WineOffer; imageOnly: boolean } | null>(null)

  // Get country information for winery
  const wineryCountry = useMemo(() => {
    return winery?.country_code ? getCountryByCode(winery.country_code, t) : null
  }, [winery, t])

  // Generate breadcrumbs based on navigation context
  const breadcrumbs = useMemo((): BreadcrumbItem[] => {
    if (!wine) return []

    // Cross-resource context: Coming from winery detail
    if (search.from === 'winery' && search.wineryId && search.wineryName) {
      return [
        { label: t('common:breadcrumbs.home'), to: '/' },
        { label: t('common:breadcrumbs.wineries'), to: '/wineries' },
        { label: search.wineryName, to: `/wineries/${search.wineryId}` },
        { label: wine.name, to: undefined }, // Current page
      ]
    }

    // Default wine path
    return [
      { label: t('common:breadcrumbs.home'), to: '/' },
      { label: t('common:breadcrumbs.myWines'), to: '/wines' },
      { label: wine.name, to: undefined }, // Current page
    ]
  }, [wine, search, t])

  const [deleteWineOpened, { open: openDeleteWine, close: closeDeleteWine }] =
    useDisclosure(false)
  const [noteModalOpened, { open: openNoteModal, close: closeNoteModal }] =
    useDisclosure(false)
  const [stockModalOpened, { open: openStockModal, close: closeStockModal }] =
    useDisclosure(false)
  const [deleteNoteId, setDeleteNoteId] = useState<string | null>(null)
  const [deleteNoteOpened, { open: openDeleteNote, close: closeDeleteNote }] =
    useDisclosure(false)
  const [askRating, setAskRating] = useState(false)
  const [editingNote, setEditingNote] = useState<TastingNote | null>(null)
  const [mergeOpened, { open: openMerge, close: closeMerge }] = useDisclosure(false)
  const [mergeTargetId, setMergeTargetId] = useState<string | null>(null)

  const mergeTargetOptions = useMemo(() => {
    if (!allWines) return []
    return allWines
      .filter((w) => w.id !== id)
      .map((w) => ({
        value: w.id,
        label: `${w.name}${w.vintage ? ` (${w.vintage})` : ''} - ${t('wines:card.quantity', { quantity: w.quantity })}`,
      }))
  }, [allWines, id, t])

  const handleConfirmMerge = () => {
    if (!mergeTargetId) return
    mergeWines.mutate(
      { sourceId: id, targetId: mergeTargetId },
      {
        onSuccess: () => {
          closeMerge()
          setMergeTargetId(null)
          navigate({ to: '/wines/$id', params: { id: mergeTargetId } })
        },
      }
    )
  }


  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      setAuthLoading(false)
    })
  }, [])

  const handleDeleteWine = async () => {
    await deleteWine.mutateAsync(id)
    closeDeleteWine()
    navigate({ to: '/wines' })
  }

  const handleAddNote = async (values: TastingNoteFormValues) => {
    await addNoteMutation.mutateAsync({
      wine_id: id,
      user_id: '', // will be replaced later
      rating: values.rating,
      notes: values.notes.trim() || null,
      tasted_at: values.tasted_at,
    })
    closeNoteModal()
    setEditingNote(null)
  }

  const handleUpdateNote = async (values: TastingNoteFormValues) => {
    if (!editingNote) return

    await updateNote.mutateAsync({
      id: editingNote.id,
      rating: values.rating,
      notes: values.notes.trim() || null,
      tasted_at: values.tasted_at,
    })
    closeNoteModal()
    setEditingNote(null)
  }

  const handleDeleteNote = async () => {
    if (!deleteNoteId) return

    await deleteNote.mutateAsync({ id: deleteNoteId, wineId: id })
    closeDeleteNote()
    setDeleteNoteId(null)
  }

  const openEditNote = (note: TastingNote) => {
    setEditingNote(note)
    openNoteModal()
  }

  const openDeleteNoteModal = (noteId: string) => {
    setDeleteNoteId(noteId)
    openDeleteNote()
  }

  const handleCloseNoteModal = () => {
    closeNoteModal()
    setEditingNote(null)
  }

  const handleAddStockMovement = async (values: StockMovementFormValues) => {
    await addStockMovement.mutateAsync({
      wine_id: id,
      user_id: '', // will be replaced in hook
      movement_type: values.movement_type,
      quantity: values.quantity,
      notes: values.notes,
      movement_date: values.movement_date,
    })
    closeStockModal()
    if (values.movement_type === 'out') setAskRating(true)
  }

  const handleQuickStockChange = (movement_type: 'in' | 'out') => {
    addStockMovement.mutate({
      wine_id: id,
      user_id: '',
      movement_type,
      quantity: 1,
      movement_date: new Date().toISOString(),
      notes: null,
    }, {
      onSuccess: () => {
        if (movement_type === 'out') setAskRating(true)
      },
    })
  }

  const handleEnrichWine = async () => {
    if (!wine) return
    try {
      const { image } = await enrichWine.mutateAsync({ wine })
      if (image) setFound({ result: { offer: null, image }, imageOnly: true })
    } catch {
      // handled in mutation onError
    }
  }

  const handleFindOffer = async () => {
    if (!wine) return
    try {
      const result = await findOffer.mutateAsync({
        wineName: wine.name,
        vintage: wine.vintage,
        wineryName: winery?.name ?? null,
        bottleSize: wine.bottle_size,
        wantImage: !wine.photo_url,
        language: i18n.language as 'en' | 'de-CH',
      })
      setFound({ result, imageOnly: false })
    } catch {
      // handled in mutation onError
    }
  }

  // Calculate if enrichment is possible
  const canEnrich = wine && (
    !wine.grapes || wine.grapes.length === 0 ||
    wine.vintage === null ||
    wine.drink_from_years === null ||
    wine.drink_window_years === null ||
    wine.winery_id === null
  )

  if (authLoading || wineLoading) {
    return (
      <Center h={400}>
        <Loader size="lg" />
      </Center>
    )
  }

  if (!user) {
    return <Navigate to="/login" />
  }

  if (!wine) {
    return (
      <Container size="md">
        <Text c="red">{t('wines:detail.notFound')}</Text>
      </Container>
    )
  }

  const isReadyToDrink =
    wine.drink_window_start &&
    wine.drink_window_end &&
    currentYear >= wine.drink_window_start &&
    currentYear <= wine.drink_window_end

  const priceSource = parsePriceSource(wine.price_source)

  return (
    <>
      {found && (
        <WineOfferModal
          wine={wine}
          result={found.result}
          imageOnly={found.imageOnly}
          onClose={() => setFound(null)}
        />
      )}
      <Container size="lg">
        <Stack gap="xl">
          {/* Page Header with Back Button and Breadcrumbs */}
          <PageHeader
            breadcrumbs={breadcrumbs}
            title={
              <div>
                <Group gap="sm">
                  <Title order={1}>{wine.name}</Title>
                  {isReadyToDrink && (
                    <Badge color="green" variant="light" size="lg">
                      {t('wines:detail.readyBadge')}
                    </Badge>
                  )}
                </Group>
              </div>
            }
            actions={
              <Group gap="xs">
                {canEnrich && (
                  <>
                    <Button
                      variant="gradient"
                      gradient={{ from: 'grape', to: 'violet', deg: 90 }}
                      leftSection={<IconSparkles size={20} />}
                      onClick={handleEnrichWine}
                      loading={enrichWine.isPending}
                      visibleFrom="sm"
                    >
                      {t('wines:enrichment.button')}
                    </Button>
                    <ActionIcon
                      size="lg"
                      variant="gradient"
                      gradient={{ from: 'grape', to: 'violet', deg: 90 }}
                      onClick={handleEnrichWine}
                      loading={enrichWine.isPending}
                      hiddenFrom="sm"
                      aria-label={t('wines:enrichment.button')}
                    >
                      <IconSparkles size={20} />
                    </ActionIcon>
                  </>
                )}
                <Button
                  variant="light"
                  color="grape"
                  leftSection={<IconMapPin size={20} />}
                  onClick={() => navigate({ to: '/wines/$id/place', params: { id } })}
                  visibleFrom="sm"
                >
                  {t('wines:detail.placeInCellar')}
                </Button>
                <ActionIcon
                  size="lg"
                  variant="light"
                  color="grape"
                  onClick={() => navigate({ to: '/wines/$id/place', params: { id } })}
                  hiddenFrom="sm"
                  aria-label={t('wines:detail.placeInCellar')}
                >
                  <IconMapPin size={20} />
                </ActionIcon>
                <Button
                  variant="light"
                  leftSection={<IconEdit size={20} />}
                  onClick={() => navigate({ to: '/wines/$id/edit', params: { id } })}
                  visibleFrom="sm"
                >
                  {t('common:buttons.edit')}
                </Button>
                <ActionIcon
                  size="lg"
                  variant="light"
                  onClick={() => navigate({ to: '/wines/$id/edit', params: { id } })}
                  hiddenFrom="sm"
                  aria-label={t('common:buttons.edit')}
                >
                  <IconEdit size={20} />
                </ActionIcon>
                <Button
                  variant="light"
                  leftSection={<IconCopyPlus size={20} />}
                  onClick={() => navigate({ to: '/wines/add', search: { copyFrom: id } })}
                  visibleFrom="sm"
                >
                  {t('wines:newVintage.button')}
                </Button>
                <ActionIcon
                  size="lg"
                  variant="light"
                  onClick={() => navigate({ to: '/wines/add', search: { copyFrom: id } })}
                  hiddenFrom="sm"
                  aria-label={t('wines:newVintage.button')}
                >
                  <IconCopyPlus size={20} />
                </ActionIcon>
                <Button
                  variant="light"
                  color="blue"
                  leftSection={<IconGitMerge size={20} />}
                  onClick={openMerge}
                  visibleFrom="sm"
                >
                  {t('common:buttons.merge')}
                </Button>
                <ActionIcon
                  size="lg"
                  variant="light"
                  color="blue"
                  onClick={openMerge}
                  hiddenFrom="sm"
                  aria-label={t('common:buttons.merge')}
                >
                  <IconGitMerge size={20} />
                </ActionIcon>
                <Button
                  variant="light"
                  color="red"
                  leftSection={<IconTrash size={20} />}
                  onClick={openDeleteWine}
                  visibleFrom="sm"
                >
                  {t('common:buttons.delete')}
                </Button>
                <ActionIcon
                  size="lg"
                  variant="light"
                  color="red"
                  onClick={openDeleteWine}
                  hiddenFrom="sm"
                  aria-label={t('common:buttons.delete')}
                >
                  <IconTrash size={20} />
                </ActionIcon>
              </Group>
            }
          />

          <SimpleGrid cols={{ base: 1, md: signedPhotoUrl ? 2 : 1 }} spacing="xl">
            {signedPhotoUrl && (
              <Paper shadow="sm" p="lg" radius="md" withBorder>
                <Image
                  src={signedPhotoUrl}
                  alt={wine.name}
                  radius="md"
                  loading="lazy"
                  fit="contain"
                  mah={500}
                />
              </Paper>
            )}

            {/* Wine Details */}
            <Paper shadow="sm" p="lg" radius="md" withBorder>
              <Stack gap="md">
                {wine.vintage && (
                  <div>
                    <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
                      {t('wines:detail.sections.vintage')}
                    </Text>
                    <Text mt="xs">{wine.vintage}</Text>
                  </div>
                )}

                <div>
                  <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
                    {t('wines:detail.sections.grapeVarieties')}
                  </Text>
                  {wine.grapes && wine.grapes.length > 0 ? (
                    <Group gap="xs" mt="xs">
                      {wine.grapes.map((grape, index) => (
                        <Badge key={index} variant="light" size="lg">
                          {grape}
                        </Badge>
                      ))}
                    </Group>
                  ) : (
                    <Text size="sm" c="dimmed" mt="xs">
                      {t('wines:detail.notSpecified')}
                    </Text>
                  )}
                </div>

                {winery && (
                  <div>
                    <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
                      Winery
                    </Text>
                    <Group mt="xs" gap="xs">
                      <Anchor component={Link} to="/wineries/$id" params={{ id: winery.id } as never} size="md">
                        {winery.name}
                      </Anchor>
                      {wineryCountry && (
                        <Text size="sm" c="dimmed">
                          {wineryCountry.flag}
                        </Text>
                      )}
                    </Group>
                  </div>
                )}

                <div>
                  <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
                    {t('wines:detail.sections.quantity')}
                  </Text>
                  <Group gap="xs" mt="xs" align="center">
                    <ActionIcon
                      size="lg"
                      variant="light"
                      color="blue"
                      radius="xl"
                      aria-label={t('wines:detail.decreaseQuantity')}
                      disabled={(wine.quantity ?? 0) <= 0 || addStockMovement.isPending}
                      onClick={() => handleQuickStockChange('out')}
                    >
                      <IconMinus size={18} />
                    </ActionIcon>
                    <Text size="md">
                      {t('common:counts.bottles', { count: wine.quantity || 0 })}
                    </Text>
                    <ActionIcon
                      size="lg"
                      variant="light"
                      color="blue"
                      radius="xl"
                      aria-label={t('wines:detail.increaseQuantity')}
                      disabled={addStockMovement.isPending}
                      onClick={() => handleQuickStockChange('in')}
                    >
                      <IconPlus size={18} />
                    </ActionIcon>
                  </Group>
                </div>

                <div>
                  <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
                    {t('wines:detail.sections.pricePerBottle')}
                  </Text>
                  <Group gap="sm" mt="xs">
                    <Text size="md" c={wine.price ? undefined : 'dimmed'}>
                      {wine.price ? `CHF ${wine.price.toFixed(2)}` : t('wines:detail.notSpecified')}
                    </Text>
                    {priceSource && <PriceSourceButton source={priceSource} />}
                    <Button
                      variant="subtle"
                      size="compact-sm"
                      leftSection={<IconWorldSearch size={16} />}
                      onClick={handleFindOffer}
                      loading={findOffer.isPending}
                    >
                      {wine.photo_url ? t('wines:offer.searchPrice') : t('wines:offer.searchPriceAndImage')}
                    </Button>
                  </Group>
                </div>

                {wine.drink_from_years !== null && wine.drink_window_years !== null && (
                  <div>
                    <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
                      {t('wines:detail.sections.drinkingWindow')}
                    </Text>
                    <Text size="md" mt="xs">
                      {wine.drink_window_start !== null
                        ? `${wine.drink_window_start} - ${wine.drink_window_end}`
                        : t('wines:detail.windowWithoutVintage')}
                    </Text>
                    <Text size="sm" c="dimmed">
                      {t('wines:detail.relativeWindow', {
                        from: wine.drink_from_years,
                        years: wine.drink_window_years,
                      })}
                    </Text>
                  </div>
                )}

                {wine.food_pairings && (
                  <div>
                    <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
                      {t('wines:detail.sections.foodPairings')}
                    </Text>
                    <Text size="md" mt="xs" style={{ whiteSpace: 'pre-line' }}>
                      {wine.food_pairings}
                    </Text>
                  </div>
                )}

                {locations && locations.length > 0 && (
                  <div>
                    <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
                      {t('wines:form.sections.location')}
                    </Text>
                    <Stack gap="xs" mt="xs">
                      {locations.map((loc) => (
                        <Paper key={loc.id} withBorder p="xs" radius="sm" bg="gray.0">
                          <Stack gap={2}>
                            <Text size="sm" fw={600}>
                              {loc.cellar?.name || t('wines:form.labels.location')}
                            </Text>
                            <Text size="xs" c="dimmed">
                              {`${t('wines:form.labels.shelf')}: ${loc.shelf}, ${t('wines:form.labels.row')}: ${loc.row}, ${t('wines:form.labels.column')}: ${loc.column}`}
                            </Text>
                          </Stack>
                        </Paper>
                      ))}
                    </Stack>
                  </div>
                )}
              </Stack>
            </Paper>
          </SimpleGrid>

          {/* Stock History Section */}
          <div>
            <Group justify="space-between" mb="md">
              <Title order={2}>{t('wines:stockMovement.title')}</Title>
              <Button leftSection={<IconPlus size={20} />} onClick={openStockModal}>
                {t('wines:stockMovement.addMovement')}
              </Button>
            </Group>

            {movementsLoading ? (
              <Center py="xl">
                <Loader />
              </Center>
            ) : (
              <StockMovementHistory
                movements={stockMovements || []}
                wineId={id}
              />
            )}
          </div>

          {/* Tasting Notes Section */}
          <div>
            <Group justify="space-between" mb="md">
              <Title order={2}>{t('wines:detail.sections.tastingNotes')}</Title>
              <Button leftSection={<IconPlus size={20} />} onClick={openNoteModal}>
                {t('wines:detail.sections.addTastingNote')}
              </Button>
            </Group>

            {notesLoading ? (
              <Center py="xl">
                <Loader />
              </Center>
            ) : tastingNotes && tastingNotes.length > 0 ? (
              <Stack gap="md">
                {tastingNotes.map((note) => (
                  <TastingNoteCard
                    key={note.id}
                    note={note}
                    onEdit={() => openEditNote(note)}
                    onDelete={() => openDeleteNoteModal(note.id)}
                  />
                ))}
              </Stack>
            ) : (
              <Paper shadow="sm" p="xl" radius="md" withBorder>
                <Stack align="center" gap="md">
                  <IconGlass size={48} stroke={1.5} color="#adb5bd" />
                  <Text c="dimmed" ta="center">
                    {t('wines:detail.emptyNotes')}
                  </Text>
                  <Button onClick={openNoteModal}>{t('wines:detail.sections.addTastingNote')}</Button>
                </Stack>
              </Paper>
            )}
          </div>
        </Stack>
      </Container>

      <RateWineModal wine={askRating ? wine : null} onClose={() => setAskRating(false)} />

      {/* Delete Wine Modal */}
      <Modal
        opened={deleteWineOpened}
        onClose={closeDeleteWine}
        title={t('common:confirmDelete.title')}
        centered
      >
        <Stack>
          <Text>
            {t('wines:detail.confirmDelete')}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={closeDeleteWine}>
              {t('common:confirmDelete.cancel')}
            </Button>
            <Button color="red" onClick={handleDeleteWine} loading={deleteWine.isPending}>
              {t('common:confirmDelete.delete')}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Add/Edit Tasting Note Modal */}
      <Modal
        opened={noteModalOpened}
        onClose={handleCloseNoteModal}
        title={editingNote ? t('wines:detail.modalEdit') : t('wines:detail.modalAdd')}
        size="lg"
        centered
      >
        <TastingNoteForm
          wineId={id}
          note={editingNote || undefined}
          onSubmit={editingNote ? handleUpdateNote : handleAddNote}
          onCancel={handleCloseNoteModal}
          isLoading={addNoteMutation.isPending || updateNote.isPending}
        />
      </Modal>

      {/* Delete Tasting Note Modal */}
      <Modal
        opened={deleteNoteOpened}
        onClose={closeDeleteNote}
        title={t('common:confirmDelete.title')}
        centered
      >
        <Stack>
          <Text>{t('wines:detail.confirmDeleteNote')}</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={closeDeleteNote}>
              {t('common:confirmDelete.cancel')}
            </Button>
            <Button
              color="red"
              onClick={handleDeleteNote}
              loading={deleteNote.isPending}
            >
              {t('common:confirmDelete.delete')}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Add Stock Movement Modal */}
      <Modal
        opened={stockModalOpened}
        onClose={closeStockModal}
        title={t('wines:stockMovement.addMovement')}
        size="lg"
        centered
      >
        <StockMovementForm
          wineId={id}
          onSubmit={handleAddStockMovement}
          onCancel={closeStockModal}
          isLoading={addStockMovement.isPending}
        />
      </Modal>

      {/* Merge Wine Modal */}
      <Modal
        opened={mergeOpened}
        onClose={closeMerge}
        title={t('wines:merge.title')}
        centered
        size="lg"
      >
        <Stack>
          <Text size="sm" c="dimmed">
            {t('wines:merge.description')}
          </Text>

          <Text size="sm">
            <strong>{t('wines:merge.source')}:</strong> {wine.name}
            {wine.vintage && ` (${wine.vintage})`} - {t('wines:card.quantity', { quantity: wine.quantity })}
          </Text>

          <Select
            label={t('wines:merge.targetLabel')}
            placeholder={t('wines:merge.targetPlaceholder')}
            data={mergeTargetOptions}
            value={mergeTargetId}
            onChange={setMergeTargetId}
            searchable
            required
          />

          <Text size="xs" c="dimmed">
            {t('wines:merge.warning')}
          </Text>

          <Group justify="flex-end">
            <Button variant="default" onClick={closeMerge}>
              {t('common:buttons.cancel')}
            </Button>
            <Button
              color="blue"
              onClick={handleConfirmMerge}
              loading={mergeWines.isPending}
              disabled={!mergeTargetId}
            >
              {t('wines:merge.confirmButton')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
