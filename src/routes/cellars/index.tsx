import { createFileRoute } from '@tanstack/react-router'
import { Alert, Button, Group, Modal, Select, Stack, Text } from '@mantine/core'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CellarView } from '../../components/CellarView'
import { Page } from '../../components/Page'
import { usePlaceWine, useWineLocations, type SlotWithWine } from '../../hooks/useWineLocations'
import { useWines } from '../../hooks/useWines'

export const Route = createFileRoute('/cellars/')({
  component: CellarOverview,
})

function CellarOverview() {
  const { t } = useTranslation(['wines', 'common'])
  const [slotToFill, setSlotToFill] = useState<SlotWithWine | null>(null)

  return (
    <Page
      size="xl"
      breadcrumbs={[
        { label: t('common:breadcrumbs.home'), to: '/' },
        { label: t('wines:overview.title') },
      ]}
      title={t('wines:overview.title')}
    >
      <CellarView
        onSlotClick={setSlotToFill}
        summary={(slots) => (
          <Stack gap={0} align="flex-end">
            <Text fw={700} size="xl">
              {slots.filter((slot) => slot.wine_id).length} / {slots.length}
            </Text>
            <Text size="xs" c="dimmed">
              {t('common:plurals.bottle_other')}
            </Text>
          </Stack>
        )}
      />
      <FillSlotModal slot={slotToFill} onClose={() => setSlotToFill(null)} />
    </Page>
  )
}

/** Puts a bottle that isn't in any cellar yet into an empty slot. */
function FillSlotModal({ slot, onClose }: { slot: SlotWithWine | null; onClose: () => void }) {
  const { t } = useTranslation(['wines', 'common'])
  const { data: wines } = useWines()
  const { data: allSlots } = useWineLocations()
  const placeWine = usePlaceWine()

  const wineOptions = useMemo(() => {
    if (!wines || !allSlots) return []
    const placed = new Map<string, number>()
    for (const { wine_id } of allSlots) {
      if (wine_id) placed.set(wine_id, (placed.get(wine_id) ?? 0) + 1)
    }
    return wines.flatMap((wine) => {
      const unplaced = (wine.quantity ?? 0) - (placed.get(wine.id) ?? 0)
      if (unplaced <= 0) return []
      const name = `${wine.name}${wine.vintage ? ` (${wine.vintage})` : ''}`
      return [
        {
          value: wine.id,
          label: `${name} — ${t('wines:overview.place.unplacedCount', { count: unplaced })}`,
        },
      ]
    })
  }, [wines, allSlots, t])

  return (
    <Modal opened={slot !== null} onClose={onClose} title={t('wines:overview.place.title')}>
      <Stack>
        {slot && (
          <Text size="sm" c="dimmed">
            {t('wines:overview.place.subtitle', {
              shelf: slot.shelf,
              row: slot.row,
              column: slot.column,
            })}
          </Text>
        )}
        {wineOptions.length === 0 ? (
          <Alert color="blue" variant="light">
            {t('wines:overview.place.noUnplaced')}
          </Alert>
        ) : (
          <Select
            label={t('wines:overview.place.selectLabel')}
            placeholder={t('wines:overview.place.selectPlaceholder')}
            data={wineOptions}
            value={null}
            onChange={(wineId) => {
              if (!slot || !wineId) return
              placeWine.mutate({ slotId: slot.id, wineId })
              onClose()
            }}
            searchable
            required
          />
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t('common:buttons.cancel')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
