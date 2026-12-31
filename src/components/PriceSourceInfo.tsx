import { ActionIcon, Anchor, Popover, Stack, Text } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { getSourceHost, type PriceSource } from '../lib/priceSource'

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

/** The same behind an info button. Opens on click, so it also works on touch screens. */
export function PriceSourceButton({ source }: { source: PriceSource }) {
  const { t } = useTranslation('wines')
  return (
    <Popover width={280} position="top" withArrow shadow="md">
      <Popover.Target>
        <ActionIcon variant="subtle" color="gray" size="sm" aria-label={t('priceSource.button')}>
          <IconInfoCircle size={18} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <PriceSourceInfo source={source} />
      </Popover.Dropdown>
    </Popover>
  )
}
