import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Badge, Button, Group, Paper, Text } from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { CellarView } from '../../../components/CellarView'
import { Page } from '../../../components/Page'
import { useGoBack } from '../../../hooks/useGoBack'
import {
  usePlaceWine,
  useUnplaceWine,
  useWineLocations,
  type SlotWithWine,
} from '../../../hooks/useWineLocations'
import { useWine } from '../../../hooks/useWines'
import { parseWineContext, wineBreadcrumbs, type WineContext } from '../../../lib/wineContext'

interface PlaceWineSearch extends WineContext {
  /** Set right after adding the wine: its page comes next instead of last. */
  added?: boolean
}

export const Route = createFileRoute('/wines/$id/place')({
  component: PlaceWine,
  validateSearch: (search: Record<string, unknown>): PlaceWineSearch => ({
    ...parseWineContext(search),
    added: search.added === true || undefined,
  }),
})

function PlaceWine() {
  const { t } = useTranslation(['wines', 'common'])
  const { id } = Route.useParams()
  const { added, ...context } = Route.useSearch()
  const navigate = useNavigate()
  const goBack = useGoBack()
  const { data: wine, isLoading } = useWine(id)
  const { data: allSlots } = useWineLocations()
  const placeWine = usePlaceWine()
  const unplaceWine = useUnplaceWine()

  const breadcrumbs = wineBreadcrumbs(t, wine, context, t('wines:placeWine.breadcrumb'))

  if (!wine) {
    return (
      <Page
        breadcrumbs={breadcrumbs}
        title=""
        isLoading={isLoading}
        notFound={t('wines:detail.notFound')}
      />
    )
  }

  const total = wine.quantity ?? 0
  const placed = (allSlots ?? []).filter((slot) => slot.wine_id === id).length
  const unplaced = Math.max(0, total - placed)

  const handleSlotClick = (slot: SlotWithWine) => {
    if (slot.wine_id === id) unplaceWine.mutate({ slotId: slot.id })
    else if (!slot.wine_id && unplaced > 0) placeWine.mutate({ slotId: slot.id, wineId: id })
  }

  const handleDone = () => {
    const winePage = { to: '/wines/$id', params: { id }, search: context } as const
    if (added) navigate({ ...winePage, replace: true })
    else goBack(winePage)
  }

  return (
    <Page
      size="xl"
      breadcrumbs={breadcrumbs}
      title={t('wines:placeWine.title', { name: wine.name })}
      subtitle={t('wines:placeWine.subtitle')}
      actions={
        <Button leftSection={<IconCheck size={20} />} onClick={handleDone}>
          {t('wines:placeWine.done')}
        </Button>
      }
    >
      <Paper shadow="sm" p="md" withBorder>
        <Group gap="sm" wrap="wrap">
          <Badge color={unplaced === 0 ? 'green' : 'grape'} variant="light" size="lg">
            {t('wines:placeWine.progress', { placed, total })}
          </Badge>
          {total > 0 && (
            <Text size="sm" c="dimmed">
              {unplaced === 0
                ? t('wines:placeWine.allPlaced')
                : t('wines:placeWine.unplacedHint', { count: unplaced })}
            </Text>
          )}
        </Group>
      </Paper>

      <CellarView placeMode={{ wineId: id }} onSlotClick={handleSlotClick} />
    </Page>
  )
}
