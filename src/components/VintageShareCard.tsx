import { Button, Paper, Stack, Text } from '@mantine/core'
import { IconArrowRight } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useVintageRatings } from '../hooks/useVintageRatings'
import { useWines } from '../hooks/useWines'
import { countByRating } from '../lib/vintageGrid'
import { VintageShareBar } from './VintageShareBar'

/** Dashboard tile; stays away while there is nothing to show. */
export function VintageShareCard() {
  const { t } = useTranslation('wines')
  const { data: wines } = useWines()
  const { data: ratings } = useVintageRatings()
  const counts = countByRating(wines ?? [], ratings ?? [])
  if (counts.good + counts.average + counts.difficult === 0) return null

  return (
    <Paper shadow="sm" p="xl" radius="md" withBorder>
      <Stack gap="md">
        <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
          {t('vintageChart.title')}
        </Text>
        <VintageShareBar counts={counts} />
        <Button
          component={Link}
          to="/vintages"
          variant="light"
          rightSection={<IconArrowRight size={16} />}
        >
          {t('vintageChart.open')}
        </Button>
      </Stack>
    </Paper>
  )
}
