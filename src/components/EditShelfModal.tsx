import { ActionIcon, Button, Group, Modal, Stack, Text } from '@mantine/core'
import { IconMinus, IconPlus } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useAddSlots, useDeleteSlots, type SlotWithWine } from '../hooks/useWineLocations'

interface EditShelfModalProps {
  cellarId: string
  /** `null` keeps the modal closed. */
  shelf: number | null
  slots: SlotWithWine[]
  onClose: () => void
}

/** Adds or removes the last row or column of a shelf; only empty ones can go. */
export function EditShelfModal({ cellarId, shelf, slots, onClose }: EditShelfModalProps) {
  const { t } = useTranslation(['wines', 'common'])
  const addSlots = useAddSlots()
  const deleteSlots = useDeleteSlots()
  const shelfSlots = slots.filter((slot) => slot.shelf === shelf)
  const size = {
    row: Math.max(0, ...shelfSlots.map((slot) => slot.row)),
    column: Math.max(0, ...shelfSlots.map((slot) => slot.column)),
  }

  const line = (axis: 'row' | 'column', other: 'row' | 'column', label: string) => {
    const last = shelfSlots.filter((slot) => slot[axis] === size[axis])
    return (
      <Group justify="space-between">
        <Text>{label}</Text>
        <Group gap="xs">
          <ActionIcon
            variant="light"
            onClick={() => deleteSlots.mutate({ slotIds: last.map((slot) => slot.id), cellarId })}
            disabled={size[axis] <= 1 || last.some((slot) => slot.wine_id !== null)}
            loading={deleteSlots.isPending}
            aria-label={`${label}: ${t('common:buttons.delete')}`}
          >
            <IconMinus size={16} />
          </ActionIcon>
          <Text fw={700} w={32} ta="center">
            {size[axis]}
          </Text>
          <ActionIcon
            variant="light"
            onClick={() => {
              if (shelf === null) return
              const coords = Array.from({ length: size[other] }, (_, i) =>
                axis === 'row'
                  ? { row: size.row + 1, column: i + 1 }
                  : { row: i + 1, column: size.column + 1 },
              )
              addSlots.mutate({ cellarId, shelf, coords })
            }}
            loading={addSlots.isPending}
            aria-label={`${label}: ${t('common:buttons.add')}`}
          >
            <IconPlus size={16} />
          </ActionIcon>
        </Group>
      </Group>
    )
  }

  return (
    <Modal
      opened={shelf !== null}
      onClose={onClose}
      title={shelf !== null && t('wines:overview.shelfNumber', { n: shelf })}
    >
      <Stack>
        <Text size="sm" c="dimmed">
          {t('wines:overview.shelfRowsColumnsHint')}
        </Text>
        {line('row', 'column', t('wines:overview.rows'))}
        {line('column', 'row', t('wines:overview.columns'))}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t('common:buttons.close')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
