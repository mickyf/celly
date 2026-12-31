import { Card, Image, Text, Badge, Group, Button, Stack, Tooltip, Anchor, UnstyledButton } from '@mantine/core'
import { IconGlass, IconTrash, IconEdit, IconEye, IconTrendingUp, IconTrendingDown } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import type { Database } from '../types/database'
import dayjs from 'dayjs'
import { useWinePhotoUrl } from '../hooks/useWinePhotoUrl'
import { getDrinkWindowStatus, getMissingFields } from '../lib/wineFilters'
import { WINE_TYPE_COLORS, getWineTypeLabel, isWineType } from '../constants/wineTypes'

type Wine = Database['public']['Tables']['wines']['Row']
type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
type StockMovement = Database['public']['Tables']['stock_movements']['Row']

interface WineCardProps {
  wine: Wine
  winery?: Tables<'wineries'> | null
  recentStockMovement?: StockMovement | null
  /** Says which data is missing. */
  showMissing?: boolean
  onView?: () => void
  onEdit?: () => void
  onDelete?: (id: string) => void
}

export function WineCard({
  wine,
  winery,
  recentStockMovement,
  showMissing = false,
  onView,
  onEdit,
  onDelete,
}: WineCardProps) {
  const { t } = useTranslation(['wines', 'common'])
  const { data: signedPhotoUrl } = useWinePhotoUrl(wine.photo_url)

  const recentMovement = recentStockMovement

  const BADGE_GAP = 3;
  const isReadyToDrink = getDrinkWindowStatus(wine) === 'ready'

  const missing = showMissing ? getMissingFields(wine) : []

  const photoBlock = signedPhotoUrl ? (
    <Image src={signedPhotoUrl} height={200} alt={wine.name} fit='contain' loading="lazy" />
  ) : (
    <div
      style={{
        height: 200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f8f9fa',
      }}
    >
      <IconGlass size={64} stroke={1.5} color="#adb5bd" />
    </div>
  )

  const photoContent = onView ? (
    <UnstyledButton
      onClick={onView}
      aria-label={t('common:buttons.viewDetails')}
      style={{ display: 'block', width: '100%' }}
    >
      {photoBlock}
    </UnstyledButton>
  ) : (
    photoBlock
  )

  return (
    <Card shadow="sm" padding="lg" radius="md" withBorder>
      {signedPhotoUrl ? (
        <Card.Section>{photoContent}</Card.Section>
      ) : (
        <Card.Section visibleFrom="sm">{photoContent}</Card.Section>
      )}

      <Stack gap="sm" mt={signedPhotoUrl ? 'md' : { base: 0, sm: 'md' }} mb="md">

        <Group justify="space-between" mb={5}>
          {onView ? (
            <Anchor
              component="button"
              onClick={onView}
              fw={700}
              size="lg"
              underline="never"
              c="inherit"
              style={{ cursor: 'pointer', border: 'none', background: 'none', padding: 0, textAlign: 'left' }}
            >
              {wine.name}
            </Anchor>
          ) : (
            <Text fw={700} size="lg">
              {wine.name}
            </Text>
          )}
        </Group>

        <div>
          {isReadyToDrink && (
            <Badge color="green" variant="light" mr={BADGE_GAP}>
              {t('wines:card.ready')}
            </Badge>
          )}

          {isWineType(wine.wine_type) && (
            <Badge color={WINE_TYPE_COLORS[wine.wine_type]} variant="filled" mr={BADGE_GAP}>
              {getWineTypeLabel(t, wine.wine_type)}
            </Badge>
          )}

          {winery && (
            <Link
              to="/wineries/$id"
              params={{ id: winery.id }}
              style={{ textDecoration: 'none' }}
            >
              <Badge color="grape" variant="outline" mr={BADGE_GAP} style={{ cursor: 'pointer' }}>
                {winery.name}
              </Badge>
            </Link>
          )}

          {wine.vintage && (
            <Badge color="yellow" variant="light" mr={BADGE_GAP}>
              {t('wines:card.vintage', { vintage: wine.vintage })}
            </Badge>
          )}

          {wine.grapes && wine.grapes.length > 0 && (
            wine.grapes.map((grape, index) => (
              <Badge key={index} variant="light" mr={BADGE_GAP}>
                {grape}
              </Badge>
            ))
          )}
        </div>

        <div>
          <Badge color='blue' variant='light' mr={BADGE_GAP}>
            {t('wines:card.quantity', { quantity: wine.quantity })}
          </Badge>
          {wine.price && (
            <Badge color='blue' variant='outline' mr={BADGE_GAP}>
              CHF {wine.price.toFixed(2)}
            </Badge>
          )}
          {wine.bottle_size && (
            <Badge color='gray' variant='light' mr={BADGE_GAP}>
              {wine.bottle_size}
            </Badge>
          )}

          {recentMovement && (
            <Tooltip label={`${dayjs(recentMovement.movement_date).format('DD.MM.YYYY')}: ${recentMovement.notes || t(`wines:stockMovement.type.${recentMovement.movement_type}`)}`}>
              <Badge
                color={recentMovement.movement_type === 'in' ? 'green' : 'orange'}
                variant="light"
                leftSection={recentMovement.movement_type === 'in' ? <IconTrendingUp size={12} /> : <IconTrendingDown size={12} />}
                mr={BADGE_GAP}
              >
                {recentMovement.movement_type === 'in' ? '+' : '-'}{recentMovement.quantity}
              </Badge>
            </Tooltip>
          )}
          {wine.drink_window_start && wine.drink_window_end && (
            <Badge color='yellow' variant='light' mr={BADGE_GAP}>
              {t('wines:card.drinkWindow', { start: wine.drink_window_start, end: wine.drink_window_end })}
            </Badge>
          )}
        </div>

        {missing.length > 0 && (
          <Text size="sm" c="orange.9">
            {t('wines:missing.label', {
              fields: missing.map((field) => t(`wines:missing.${field}`)).join(', '),
            })}
          </Text>
        )}
      </Stack>

      <Card.Section withBorder inheritPadding py="xs" mt="auto">
        <Group gap="xs" justify='flex-start'>
          {onView && (
            <Button
              variant="filled"
              leftSection={<IconEye size={16} />}
              onClick={onView}
            >
              {t('common:buttons.viewDetails')}
            </Button>
          )}

          {onEdit && (
            <Button
              ml="auto"
              variant="light"
              leftSection={<IconEdit size={16} />}
              onClick={onEdit}
              pr={0}
              aria-label={t('common:buttons.edit')}
            />
          )}

          {onDelete && (
            <Button
              variant="light"
              color="red"
              leftSection={<IconTrash size={16} />}
              onClick={() => onDelete(wine.id)}
              pr={0}
              aria-label={t('common:buttons.delete')}
            />
          )}
        </Group>
      </Card.Section>
    </Card>
  )
}
