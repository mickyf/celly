import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  Text,
  Stack,
  Group,
  Button,
  Paper,
  SimpleGrid,
} from '@mantine/core'
import { IconEdit, IconTrash } from '@tabler/icons-react'
import { useMemo } from 'react'
import { useWinery, useDeleteWinery } from '../../../hooks/useWineries'
import { useWines } from '../../../hooks/useWines'
import { useStockMovements } from '../../../hooks/useStockMovements'
import { WineCard } from '../../../components/WineCard'
import { useDisclosure } from '@mantine/hooks'
import { useTranslation } from 'react-i18next'
import { getCountryByCode } from '../../../constants/countries'
import { ConfirmDeleteModal } from '../../../components/ConfirmDeleteModal'
import { Page } from '../../../components/Page'
import { useGoBack } from '../../../hooks/useGoBack'

export const Route = createFileRoute('/wineries/$id/')({
  component: WineryDetail,
})

function WineryDetail() {
  const { t } = useTranslation(['wineries', 'common'])
  const { id } = Route.useParams()
  const navigate = useNavigate()
  const goBack = useGoBack()
  const { data: winery, isLoading: wineryLoading } = useWinery(id)
  const { data: wineryWines = [], isLoading: winesLoading } = useWines(id)
  const { data: allStockMovements } = useStockMovements()
  const deleteWinery = useDeleteWinery()

  const [deleteOpened, { open: openDelete, close: closeDelete }] = useDisclosure(false)

  // Create recent stock movement lookup map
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

  const handleDelete = async () => {
    try {
      await deleteWinery.mutateAsync(id)
      goBack({ to: '/wineries' })
    } catch {
      // handled in mutation onError
    }
  }

  const breadcrumbs = [
    { label: t('common:breadcrumbs.home'), to: '/' },
    { label: t('common:breadcrumbs.wineries'), to: '/wineries' },
    { label: winery?.name ?? '…' },
  ]

  if (!winery || winesLoading) {
    return (
      <Page
        breadcrumbs={breadcrumbs}
        title=""
        isLoading={wineryLoading || winesLoading}
        notFound={t('wineries:detail.notFound')}
      />
    )
  }

  const country = winery.country_code ? getCountryByCode(winery.country_code, t) : null
  const canDelete = wineryWines.length === 0

  return (
    <>
      <Page
        size="lg"
        breadcrumbs={breadcrumbs}
        title={winery.name}
        subtitle={country && `${country.flag} ${country.name}`}
        actions={
          <Group>
            <Button
              leftSection={<IconEdit size={20} />}
              onClick={() => navigate({ to: '/wineries/$id/edit', params: { id } })}
            >
              {t('common:buttons.edit')}
            </Button>
            <Button
              color="red"
              leftSection={<IconTrash size={20} />}
              onClick={openDelete}
              disabled={!canDelete}
            >
              {t('common:buttons.delete')}
            </Button>
          </Group>
        }
      >
        <Paper shadow="sm" p="lg" radius="md" withBorder>
          <Stack gap="md">
            <div>
              <Text fw={700} size="lg" mb="xs">
                {t('wineries:detail.sections.wines')}
              </Text>
              <Text size="sm" c="dimmed">
                {t('wineries:card.wineCount', { count: wineryWines.length })}
              </Text>
            </div>

            {wineryWines.length > 0 ? (
              <SimpleGrid type="container" cols={{ base: 1, '450px': 2, '670px': 3 }} spacing="lg">
                {wineryWines.map((wine) => (
                  <WineCard
                    key={wine.id}
                    wine={wine}
                    winery={winery}
                    recentStockMovement={recentStockMovementMap.get(wine.id)}
                    onView={() => navigate({
                      to: '/wines/$id',
                      params: { id: wine.id },
                      search: { from: 'winery', wineryId: winery.id, wineryName: winery.name }
                    })}
                    onEdit={() =>
                      navigate({
                        to: '/wines/$id/edit',
                        params: { id: wine.id },
                        search: { from: 'winery', wineryId: winery.id, wineryName: winery.name }
                      })
                    }
                  />
                ))}
              </SimpleGrid>
            ) : (
              <Text c="dimmed" ta="center" py="xl">
                {t('wineries:detail.emptyWines')}
              </Text>
            )}
          </Stack>
        </Paper>
      </Page>

      <ConfirmDeleteModal
        opened={deleteOpened}
        onClose={closeDelete}
        onConfirm={handleDelete}
        message={t('wineries:detail.confirmDelete')}
        isLoading={deleteWinery.isPending}
      />
    </>
  )
}
