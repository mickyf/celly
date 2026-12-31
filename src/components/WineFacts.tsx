import type { ReactNode } from 'react'
import { ActionIcon, Anchor, Badge, Box, Button, Group, Paper, Stack, Text } from '@mantine/core'
import { IconMinus, IconPlus, IconWorldSearch } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { getCountryByCode } from '../constants/countries'
import { useAddStockMovement } from '../hooks/useStockMovements'
import { useWineLocations } from '../hooks/useWineLocations'
import { parsePriceSource } from '../lib/priceSource'
import type { Tables } from '../types/database'
import { VintageRating } from './VintageRating'
import { PriceSourceButton } from './PriceSourceInfo'

type Wine = Tables<'wines'>

interface WineFactsProps {
  wine: Wine
  winery?: Tables<'wineries'>
  /** Called after a bottle was taken out. */
  onWithdrawn: () => void
  onFindOffer: () => void
  isFindingOffer: boolean
}

/** Everything known about a wine, with quick changes to its stock. */
export function WineFacts({ wine, winery, onWithdrawn, onFindOffer, isFindingOffer }: WineFactsProps) {
  const { t } = useTranslation(['wines', 'common'])
  const { data: locations } = useWineLocations(wine.id)
  const priceSource = parsePriceSource(wine.price_source)
  const country = winery?.country_code ? getCountryByCode(winery.country_code, t) : null

  return (
    <Paper shadow="sm" p="lg" radius="md" withBorder>
      <Stack gap="md">
        {wine.vintage && (
          <Fact label={t('wines:detail.sections.vintage')}>
            <Text>{wine.vintage}</Text>
            {wine.region && (
              <VintageRating
                region={wine.region}
                vintage={wine.vintage}
                wineType={wine.wine_type}
                country={winery?.country_code ?? null}
              />
            )}
          </Fact>
        )}

        <Fact label={t('wines:detail.sections.grapeVarieties')}>
          {wine.grapes?.length ? (
            <Group gap="xs">
              {wine.grapes.map((grape) => (
                <Badge key={grape} variant="light" size="lg">
                  {grape}
                </Badge>
              ))}
            </Group>
          ) : (
            <Text size="sm" c="dimmed">
              {t('wines:detail.notSpecified')}
            </Text>
          )}
        </Fact>

        {winery && (
          <Fact label={t('wines:form.labels.winery')}>
            <Group gap="xs">
              <Anchor component={Link} to="/wineries/$id" params={{ id: winery.id } as never} size="md">
                {winery.name}
              </Anchor>
              {country && (
                <Text size="sm" c="dimmed">
                  {country.flag}
                </Text>
              )}
            </Group>
          </Fact>
        )}

        {wine.region && (
          <Fact label={t('wines:form.labels.region')}>
            <Text>{wine.region}</Text>
          </Fact>
        )}

        <Fact label={t('wines:detail.sections.quantity')}>
          <QuickStock wine={wine} onWithdrawn={onWithdrawn} />
        </Fact>

        <Fact label={t('wines:detail.sections.pricePerBottle')}>
          <Group gap="sm">
            <Text size="md" c={wine.price ? undefined : 'dimmed'}>
              {wine.price ? `CHF ${wine.price.toFixed(2)}` : t('wines:detail.notSpecified')}
            </Text>
            {priceSource && <PriceSourceButton source={priceSource} />}
            <Button
              variant="subtle"
              size="compact-sm"
              leftSection={<IconWorldSearch size={16} />}
              onClick={onFindOffer}
              loading={isFindingOffer}
            >
              {wine.photo_url ? t('wines:offer.searchPrice') : t('wines:offer.searchPriceAndImage')}
            </Button>
          </Group>
        </Fact>

        {wine.drink_from_years !== null && wine.drink_window_years !== null && (
          <Fact label={t('wines:detail.sections.drinkingWindow')}>
            <Text size="md">
              {wine.drink_window_start !== null
                ? `${wine.drink_window_start} - ${wine.drink_window_end}`
                : t('wines:detail.windowWithoutVintage')}
            </Text>
            <Text size="sm" c="dimmed">
              {t('wines:detail.relativeWindow', {
                from: wine.drink_from_years,
                years: wine.drink_window_years,
              })}
            </Text>
          </Fact>
        )}

        {wine.food_pairings && (
          <Fact label={t('wines:detail.sections.foodPairings')}>
            <Text size="md" style={{ whiteSpace: 'pre-line' }}>
              {wine.food_pairings}
            </Text>
          </Fact>
        )}

        {!!locations?.length && (
          <Fact label={t('wines:form.sections.location')}>
            <Stack gap="xs">
              {locations.map((slot) => (
                <Paper key={slot.id} withBorder p="xs" radius="sm" bg="gray.0">
                  <Text size="sm" fw={600}>
                    {slot.cellar?.name || t('wines:form.labels.location')}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {`${t('wines:form.labels.shelf')}: ${slot.shelf}, ${t('wines:form.labels.row')}: ${slot.row}, ${t('wines:form.labels.column')}: ${slot.column}`}
                  </Text>
                </Paper>
              ))}
            </Stack>
          </Fact>
        )}
      </Stack>
    </Paper>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Text size="sm" c="dimmed" tt="uppercase" fw={700}>
        {label}
      </Text>
      <Box mt="xs">{children}</Box>
    </div>
  )
}

/** The stock with buttons to add or take out a single bottle. */
function QuickStock({ wine, onWithdrawn }: { wine: Wine; onWithdrawn: () => void }) {
  const { t } = useTranslation(['wines', 'common'])
  const addMovement = useAddStockMovement()
  const quantity = wine.quantity ?? 0

  const change = (movement_type: 'in' | 'out') =>
    addMovement.mutate(
      {
        wine_id: wine.id,
        movement_type,
        quantity: 1,
        movement_date: new Date().toISOString(),
        notes: null,
      },
      {
        onSuccess: () => {
          if (movement_type === 'out') onWithdrawn()
        },
      },
    )

  const button = { size: 'lg', variant: 'light', color: 'blue', radius: 'xl' } as const
  return (
    <Group gap="xs" align="center">
      <ActionIcon
        {...button}
        aria-label={t('wines:detail.decreaseQuantity')}
        disabled={quantity <= 0 || addMovement.isPending}
        onClick={() => change('out')}
      >
        <IconMinus size={18} />
      </ActionIcon>
      <Text size="md">{t('common:counts.bottles', { count: quantity })}</Text>
      <ActionIcon
        {...button}
        aria-label={t('wines:detail.increaseQuantity')}
        disabled={addMovement.isPending}
        onClick={() => change('in')}
      >
        <IconPlus size={18} />
      </ActionIcon>
    </Group>
  )
}
