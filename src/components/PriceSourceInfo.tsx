import { Anchor, Stack, Text } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { getSourceHost, type PriceSource } from '../lib/priceSource'
import { InfoButton } from './InfoButton'

export function PriceSourceInfo({ source }: { source: PriceSource }) {
  const { t, i18n } = useTranslation('wines')
  const date = source.searchedAt ? new Date(source.searchedAt).toLocaleDateString(i18n.language) : ''
  return (
    <Stack gap={2}>
      <Text size="xs" c="dimmed">
        {t('priceSource.found')}{' '}
        <Anchor href={source.url} target="_blank" rel="noopener noreferrer" size="xs" title={source.title}>
          {getSourceHost(source.url)}
        </Anchor>
        {date && ` (${date})`}
        {source.originalCurrency !== 'CHF' &&
          `, ${source.originalCurrency} ${source.originalPrice.toFixed(2)}`}
        {source.verified && ` · ${t('priceSource.verified')}`}
      </Text>
      {source.note && (
        <Text size="xs" c="dimmed">
          {source.note}
        </Text>
      )}
    </Stack>
  )
}

/** The same behind an info button. */
export function PriceSourceButton({ source }: { source: PriceSource }) {
  const { t } = useTranslation('wines')
  return (
    <InfoButton label={t('priceSource.button')}>
      <PriceSourceInfo source={source} />
    </InfoButton>
  )
}
