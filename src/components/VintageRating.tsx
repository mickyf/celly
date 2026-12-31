import { Anchor, Badge, Button, Group, Text } from '@mantine/core'
import { IconWorldSearch } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import {
  getVintageRatingLabel,
  isVintageRating,
  VINTAGE_RATING_LOOKS,
} from '../constants/vintageRatings'
import { useRateVintages, useVintageRatings } from '../hooks/useVintageRatings'
import { useWines } from '../hooks/useWines'
import { getSourceHost } from '../lib/priceSource'
import { InfoButton } from './InfoButton'

interface VintageRatingProps {
  region: string
  vintage: number
  country: string | null
}

/** How the vintage was in the region. Looked up on the web only on request. */
export function VintageRating({ region, vintage, country }: VintageRatingProps) {
  const { t, i18n } = useTranslation('wines')
  const { data: ratings, isLoading } = useVintageRatings()
  const { data: wines } = useWines()
  const rateVintages = useRateVintages()

  const ofRegion = (ratings ?? []).filter((entry) => entry.region === region)
  const known = ofRegion.find((entry) => entry.vintage === vintage)
  const rating = isVintageRating(known?.rating) ? known.rating : null
  const look = rating && VINTAGE_RATING_LOOKS[rating]

  if (isLoading) return null

  if (known && rating && look) {
    return (
      <>
        <Group gap="xs">
          <Badge style={{ background: look.fill, color: look.text }} leftSection={look.sign}>
            {getVintageRatingLabel(t, rating)}
          </Badge>
          {known.source_url && (
            <InfoButton label={t('wines:vintageRating.sourceButton')}>
              <Text size="xs" c="dimmed">
                {t('wines:vintageRating.source', { region, vintage })}{' '}
                <Anchor
                  href={known.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="xs"
                  title={known.source_title ?? undefined}
                >
                  {getSourceHost(known.source_url)}
                </Anchor>
                {` (${new Date(known.checked_at).toLocaleDateString(i18n.language)})`}
              </Text>
            </InfoButton>
          )}
        </Group>
        {known.note && (
          <Text size="sm" c="dimmed" mt={4}>
            {known.note}
          </Text>
        )}
      </>
    )
  }

  // One search covers all vintages of the region that nobody has looked up yet.
  const open = (wines ?? []).flatMap((wine) =>
    wine.region === region && wine.vintage && !ofRegion.some((entry) => entry.vintage === wine.vintage)
      ? [wine.vintage]
      : [],
  )

  return (
    <Group gap="xs">
      {known && (
        <Text size="sm" c="dimmed">
          {t('wines:vintageRating.nothing')}
        </Text>
      )}
      <Button
        variant="subtle"
        size="compact-sm"
        leftSection={<IconWorldSearch size={16} />}
        onClick={() =>
          rateVintages.mutate({ region, country, vintages: [...new Set([vintage, ...open])] })
        }
        loading={rateVintages.isPending}
      >
        {t(known ? 'wines:vintageRating.lookUpAgain' : 'wines:vintageRating.lookUp')}
      </Button>
    </Group>
  )
}
