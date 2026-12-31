import { Box, Group, Text } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import {
  getVintageRatingLabel,
  VINTAGE_RATING_LOOKS,
  VINTAGE_RATINGS,
} from '../constants/vintageRatings'
import type { RatingCounts } from '../lib/vintageGrid'

/** One bar with the share of bottles from good, average and difficult vintages. */
export function VintageShareBar({ counts }: { counts: RatingCounts }) {
  const { t } = useTranslation(['wines', 'common'])
  const parts = [
    ...VINTAGE_RATINGS.map((rating) => ({
      key: rating,
      count: counts[rating],
      label: `${VINTAGE_RATING_LOOKS[rating].sign} ${getVintageRatingLabel(t, rating)}`,
      background: VINTAGE_RATING_LOOKS[rating].fill,
    })),
    {
      key: 'unknown',
      count: counts.unknown,
      label: t('wines:vintageChart.unknown'),
      background: 'repeating-linear-gradient(45deg, #fff 0 3px, #dee2e6 3px 5px)',
    },
  ].filter((part) => part.count > 0)

  return (
    <div>
      <Group gap={2} wrap="nowrap" h={20} aria-hidden>
        {parts.map(({ key, count, background }) => (
          <Box key={key} h="100%" style={{ flex: count, minWidth: 4, borderRadius: 4, background }} />
        ))}
      </Group>
      <Group gap="md" mt="xs">
        {parts.map(({ key, count, label, background }) => (
          <Group key={key} gap={6} wrap="nowrap">
            <Box w={12} h={12} style={{ borderRadius: 3, background }} aria-hidden />
            <Text size="sm">
              {label}: <strong>{t('common:counts.bottles', { count })}</strong>
            </Text>
          </Group>
        ))}
      </Group>
    </div>
  )
}
