import { useMemo, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Badge, Group, Image, Paper, SimpleGrid } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import {
  IconCopyPlus,
  IconEdit,
  IconGitMerge,
  IconMapPin,
  IconSparkles,
  IconTrash,
} from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { ConfirmDeleteModal } from '../../../components/ConfirmDeleteModal'
import { MergeModal } from '../../../components/MergeModal'
import { Page } from '../../../components/Page'
import { RateWineModal } from '../../../components/RateWineModal'
import { ResponsiveButton } from '../../../components/ResponsiveButton'
import { WineFacts } from '../../../components/WineFacts'
import { WineNotesSection } from '../../../components/WineNotesSection'
import { WineOfferModal } from '../../../components/WineOfferModal'
import { WineStockSection } from '../../../components/WineStockSection'
import { useGoBack } from '../../../hooks/useGoBack'
import { useEnrichWine } from '../../../hooks/useWineEnrichment'
import { useFindWineOffer } from '../../../hooks/useWineOffer'
import { useWinePhotoUrl } from '../../../hooks/useWinePhotoUrl'
import { useWinery } from '../../../hooks/useWineries'
import { useDeleteWine, useMergeWines, useWine, useWines } from '../../../hooks/useWines'
import type { WineOffer } from '../../../lib/claude'
import { parseWineContext, wineBreadcrumbs } from '../../../lib/wineContext'
import type { Tables } from '../../../types/database'

type Wine = Tables<'wines'>

export const Route = createFileRoute('/wines/$id/')({
  component: WineDetail,
  validateSearch: parseWineContext,
})

function WineDetail() {
  const { t } = useTranslation('wines')
  const { id } = Route.useParams()
  const search = Route.useSearch()
  const { data: wine, isLoading } = useWine(id)

  if (!wine) {
    return (
      <Page
        breadcrumbs={wineBreadcrumbs(t, wine, search)}
        title=""
        isLoading={isLoading}
        notFound={t('detail.notFound')}
      />
    )
  }
  // Keyed, so that another wine doesn't open with the dialogs of this one.
  return <WinePage key={id} wine={wine} />
}

function WinePage({ wine }: { wine: Wine }) {
  const { t, i18n } = useTranslation(['wines', 'common'])
  const { id } = wine
  const search = Route.useSearch()
  const navigate = useNavigate()
  const goBack = useGoBack()
  const [currentYear] = useState(() => new Date().getFullYear())
  const { data: photoUrl } = useWinePhotoUrl(wine.photo_url)
  const { data: winery } = useWinery(wine.winery_id || '')
  const deleteWine = useDeleteWine()
  const enrichWine = useEnrichWine()
  const findOffer = useFindWineOffer()
  const [found, setFound] = useState<{ result: WineOffer; imageOnly: boolean } | null>(null)
  const [askRating, setAskRating] = useState(false)
  const [deleteOpened, deleteModal] = useDisclosure(false)
  const [mergeOpened, mergeModal] = useDisclosure(false)

  const canEnrich =
    !wine.grapes?.length ||
    wine.vintage === null ||
    wine.drink_from_years === null ||
    wine.drink_window_years === null ||
    wine.winery_id === null

  const isReadyToDrink =
    wine.drink_window_start !== null &&
    wine.drink_window_end !== null &&
    currentYear >= wine.drink_window_start &&
    currentYear <= wine.drink_window_end

  const handleEnrich = () =>
    enrichWine.mutate(
      { wine },
      {
        onSuccess: ({ image }) => {
          if (image) setFound({ result: { offer: null, image }, imageOnly: true })
        },
      },
    )

  const handleFindOffer = () =>
    findOffer.mutate(
      {
        wineName: wine.name,
        vintage: wine.vintage,
        wineryName: winery?.name ?? null,
        bottleSize: wine.bottle_size,
        wantImage: !wine.photo_url,
        language: i18n.language as 'en' | 'de-CH',
      },
      { onSuccess: (result) => setFound({ result, imageOnly: false }) },
    )

  return (
    <>
      <Page
        size="lg"
        breadcrumbs={wineBreadcrumbs(t, wine, search)}
        title={wine.name}
        badge={
          isReadyToDrink && (
            <Badge color="green" variant="light" size="lg">
              {t('wines:detail.readyBadge')}
            </Badge>
          )
        }
        actions={
          <Group gap="xs">
            {canEnrich && (
              <ResponsiveButton
                label={t('wines:enrichment.button')}
                icon={<IconSparkles size={20} />}
                variant="gradient"
                gradient={{ from: 'grape', to: 'violet', deg: 90 }}
                onClick={handleEnrich}
                loading={enrichWine.isPending}
              />
            )}
            <ResponsiveButton
              label={t('wines:detail.placeInCellar')}
              icon={<IconMapPin size={20} />}
              variant="light"
              color="grape"
              onClick={() => navigate({ to: '/wines/$id/place', params: { id }, search })}
            />
            <ResponsiveButton
              label={t('common:buttons.edit')}
              icon={<IconEdit size={20} />}
              variant="light"
              onClick={() => navigate({ to: '/wines/$id/edit', params: { id }, search })}
            />
            <ResponsiveButton
              label={t('wines:newVintage.button')}
              icon={<IconCopyPlus size={20} />}
              variant="light"
              onClick={() => navigate({ to: '/wines/add', search: { copyFrom: id } })}
            />
            <ResponsiveButton
              label={t('common:buttons.merge')}
              icon={<IconGitMerge size={20} />}
              variant="light"
              color="blue"
              onClick={mergeModal.open}
            />
            <ResponsiveButton
              label={t('common:buttons.delete')}
              icon={<IconTrash size={20} />}
              variant="light"
              color="red"
              onClick={deleteModal.open}
            />
          </Group>
        }
      >
        <SimpleGrid type="container" cols={{ base: 1, '670px': photoUrl ? 2 : 1 }} spacing="xl">
          {photoUrl && (
            <Paper shadow="sm" p="lg" radius="md" withBorder>
              <Image src={photoUrl} alt={wine.name} radius="md" loading="lazy" fit="contain" mah={500} />
            </Paper>
          )}
          <WineFacts
            wine={wine}
            winery={winery}
            onWithdrawn={() => setAskRating(true)}
            onFindOffer={handleFindOffer}
            isFindingOffer={findOffer.isPending}
          />
        </SimpleGrid>

        <WineStockSection wineId={id} onWithdrawn={() => setAskRating(true)} />
        <WineNotesSection wineId={id} />
      </Page>

      {found && (
        <WineOfferModal
          wine={wine}
          result={found.result}
          imageOnly={found.imageOnly}
          onClose={() => setFound(null)}
        />
      )}
      <RateWineModal wine={askRating ? wine : null} onClose={() => setAskRating(false)} />
      <MergeWine wine={wine} opened={mergeOpened} onClose={mergeModal.close} />
      <ConfirmDeleteModal
        opened={deleteOpened}
        onClose={deleteModal.close}
        onConfirm={() => deleteWine.mutate(id, { onSuccess: () => goBack({ to: '/wines' }) })}
        message={t('wines:detail.confirmDelete')}
        isLoading={deleteWine.isPending}
      />
    </>
  )
}

function MergeWine({ wine, opened, onClose }: { wine: Wine; opened: boolean; onClose: () => void }) {
  const { t } = useTranslation('wines')
  const navigate = useNavigate()
  const { data: wines } = useWines()
  const mergeWines = useMergeWines()

  const { source, targets } = useMemo(() => {
    const describe = ({ name, vintage, quantity }: Wine) =>
      `${name}${vintage ? ` (${vintage})` : ''} - ${t('card.quantity', { quantity })}`
    return {
      source: describe(wine),
      targets: (wines ?? [])
        .filter((other) => other.id !== wine.id)
        .map((other) => ({ value: other.id, label: describe(other) })),
    }
  }, [wine, wines, t])

  return (
    <MergeModal
      namespace="wines"
      opened={opened}
      onClose={onClose}
      source={source}
      targets={targets}
      onMerge={(targetId) =>
        mergeWines.mutate(
          { sourceId: wine.id, targetId },
          {
            onSuccess: () => {
              onClose()
              // The merged wine no longer exists, so "back" must not lead to it.
              navigate({ to: '/wines/$id', params: { id: targetId }, replace: true })
            },
          },
        )
      }
      isLoading={mergeWines.isPending}
    />
  )
}
