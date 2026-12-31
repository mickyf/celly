import { useMemo, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Button, Modal, Paper, Stack, Text } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconBottle, IconCalendarStats } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '../components/EmptyState'
import { Page } from '../components/Page'
import { VintageGrid } from '../components/VintageGrid'
import { VintageRating } from '../components/VintageRating'
import { VintageShareBar } from '../components/VintageShareBar'
import { useVintageRatings } from '../hooks/useVintageRatings'
import { useWineries } from '../hooks/useWineries'
import { useWines } from '../hooks/useWines'
import {
  countByRating,
  groupByCountry,
  toVintageGrid,
  type VintageCell,
  type VintageRow,
} from '../lib/vintageGrid'

export const Route = createFileRoute('/vintages')({
  component: VintagesPage,
})

function VintagesPage() {
  const { t } = useTranslation(['wines', 'common'])
  const navigate = useNavigate()
  const { data: wines, isLoading: winesLoading } = useWines()
  const { data: ratings, isLoading: ratingsLoading } = useVintageRatings()
  const { data: wineries } = useWineries()
  const [showAll, { open: openAll }] = useDisclosure(false)
  const [selected, setSelected] = useState<{ row: VintageRow; cell: VintageCell } | null>(null)

  const { years, hasOlder, rows, left } = useMemo(
    () => toVintageGrid(wines ?? [], ratings ?? [], wineries),
    [wines, ratings, wineries],
  )
  const counts = useMemo(() => countByRating(wines ?? [], ratings ?? []), [wines, ratings])
  // Regions with a single bottle would make most of the chart; but don't fold away just one.
  const main = rows.filter((row) => row.bottles > 1)
  const folded = rows.length - main.length
  const isFolded = !showAll && main.length > 0 && folded > 1
  const countries = groupByCountry(rows).flatMap((group) => {
    const shown = isFolded ? group.rows.filter((row) => row.bottles > 1) : group.rows
    return shown.length > 0 ? [{ ...group, rows: shown }] : []
  })

  return (
    <Page
      size="lg"
      breadcrumbs={[
        { label: t('common:breadcrumbs.home'), to: '/' },
        { label: t('wines:vintageChart.title') },
      ]}
      title={t('wines:vintageChart.title')}
      subtitle={t('wines:vintageChart.subtitle')}
      isLoading={winesLoading || ratingsLoading}
    >
      {rows.length === 0 ? (
        <EmptyState
          icon={<IconCalendarStats size={48} stroke={1.5} />}
          message={t('wines:vintageChart.empty')}
        />
      ) : (
        <>
          <Paper shadow="sm" p="lg" radius="md" withBorder>
            <VintageShareBar counts={counts} />
          </Paper>
          <Paper shadow="sm" p="lg" radius="md" withBorder>
            <Stack gap="md">
              <Text size="sm" c="dimmed">
                {t('wines:vintageChart.legend')}
              </Text>
              <VintageGrid
                years={years}
                hasOlder={hasOlder}
                countries={countries}
                onSelect={(row, cell) => setSelected({ row, cell })}
              />
              {isFolded && (
                <Button variant="subtle" onClick={openAll}>
                  {t('wines:vintageChart.more', { count: folded })}
                </Button>
              )}
              {left > 0 && (
                <Text size="xs" c="dimmed">
                  {t('wines:vintageChart.left', { count: left })}
                </Text>
              )}
            </Stack>
          </Paper>
        </>
      )}

      <Modal
        opened={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.row.region}
        centered
      >
        {selected && (
          <Stack gap="lg">
            {selected.cell.vintages.map((vintage) => (
              <Stack key={vintage} gap={4}>
                <Text fw={700}>{vintage}</Text>
                <VintageRating
                  region={selected.row.region}
                  vintage={vintage}
                  wineType={selected.cell.wineType}
                  country={selected.row.country}
                />
              </Stack>
            ))}
            {selected.cell.bottles > 0 && (
              <Button
                variant="light"
                leftSection={<IconBottle size={18} />}
                onClick={() =>
                  navigate({
                    to: '/wines',
                    search: {
                      regions: [selected.row.region],
                      vintageMin: selected.cell.vintages[0],
                      vintageMax: selected.cell.vintages.at(-1),
                    },
                  })
                }
              >
                {t('wines:vintageChart.showWines', { count: selected.cell.bottles })}
              </Button>
            )}
          </Stack>
        )}
      </Modal>
    </Page>
  )
}
