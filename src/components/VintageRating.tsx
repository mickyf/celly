import { Fragment } from 'react'
import { Anchor, Badge, Button, Group, Text } from '@mantine/core'
import { IconWorldSearch } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { getVintageRatingLabel, VINTAGE_RATING_LOOKS } from '../constants/vintageRatings'
import { getWineTypeLabel } from '../constants/wineTypes'
import { useRateVintages, useVintageRatings } from '../hooks/useVintageRatings'
import { useWines } from '../hooks/useWines'
import { getSourceHost } from '../lib/priceSource'
import { ratingFor } from '../lib/vintageRatings'
import { InfoButton } from './InfoButton'

interface VintageRatingProps {
  region: string
  vintage: number
  country: string | null
  wineType: string | null
}

/** How the vintage was in the region. Looked up on the web only on request. */
export function VintageRating({ region, vintage, country, wineType }: VintageRatingProps) {
  const { t, i18n } = useTranslation('wines')
  const { data: ratings, isLoading } = useVintageRatings()
  const { data: wines } = useWines()
  const rateVintages = useRateVintages()

  const ofRegion = (ratings ?? []).filter((entry) => entry.region === region)
  const known = ofRegion.find((entry) => entry.vintage === vintage)
  const rating = known && ratingFor(known, wineType)
  const byColour = [
    { type: 'red', value: known?.red },
    { type: 'white', value: known?.white },
  ] as const
  const look = rating && VINTAGE_RATING_LOOKS[rating]

  if (isLoading) return null

  if (known && rating && look) {
    return (
      <>
        <Group gap="xs">
          <Badge style={{ background: look.fill, color: look.text }} leftSection={look.sign}>
            {getVintageRatingLabel(t, rating)}
            {known.preliminary && ` (${t('wines:vintageRating.preliminary')})`}
          </Badge>
          {known.sources.length > 0 && (
            <InfoButton label={t('wines:vintageRating.sourceButton')}>
              <Text size="xs" c="dimmed">
                {t('wines:vintageRating.source', { region, vintage })}{' '}
                {known.sources.map(({ url, title }, i) => (
                  <Fragment key={url}>
                    {i > 0 && ', '}
                    <Anchor href={url} target="_blank" rel="noopener noreferrer" size="xs" title={title}>
                      {getSourceHost(url)}
                    </Anchor>
                  </Fragment>
                ))}
                {` (${new Date(known.checkedAt).toLocaleDateString(i18n.language)})`}
              </Text>
            </InfoButton>
          )}
        </Group>
        {byColour.some(({ value }) => value && value !== rating) && (
          <Text size="sm" mt={4}>
            {byColour
              .flatMap(({ type, value }) =>
                value ? [`${getWineTypeLabel(t, type)}: ${getVintageRatingLabel(t, value)}`] : [],
              )
              .join(' · ')}
          </Text>
        )}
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
