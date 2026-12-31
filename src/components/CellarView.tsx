import { useState, type ReactNode } from 'react'
import {
  ActionIcon,
  Alert,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  NumberInput,
  Paper,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconInfoCircle, IconPlus } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useAddCellar, useCellars } from '../hooks/useCellars'
import { useCreateShelf, useWineLocations, type SlotWithWine } from '../hooks/useWineLocations'
import { CellarVisualizer } from './CellarVisualizer'
import { EditShelfModal } from './EditShelfModal'

interface CellarViewProps {
  onSlotClick: (slot: SlotWithWine) => void
  /** Places this wine: its bottles are highlighted, and shelves can't be edited. */
  placeMode?: { wineId: string }
  /** Shown beside the cellar selection. */
  summary?: (slots: SlotWithWine[]) => ReactNode
}

/** Choose a cellar and see its shelves; add cellars and shelves. */
export function CellarView({ onSlotClick, placeMode, summary }: CellarViewProps) {
  const { t } = useTranslation(['wines', 'common'])
  const { data: cellars, isLoading } = useCellars()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const cellarId = selectedId ?? cellars?.[0]?.id ?? null
  const { data: slots } = useWineLocations(undefined, cellarId || undefined)
  const [cellarOpened, cellarModal] = useDisclosure(false)
  const [shelfOpened, shelfModal] = useDisclosure(false)
  const [editingShelf, setEditingShelf] = useState<number | null>(null)

  if (isLoading) {
    return (
      <Center py="xl">
        <Loader />
      </Center>
    )
  }

  return (
    <>
      <Modal opened={cellarOpened} onClose={cellarModal.close} title={t('wines:form.buttons.addCellar')}>
        <AddCellarForm
          onAdded={(id) => {
            setSelectedId(id)
            cellarModal.close()
          }}
        />
      </Modal>

      {!cellars?.length && (
        <Paper shadow="sm" p="xl" withBorder>
          <Stack align="center" gap="md">
            <Alert
              icon={<IconInfoCircle size={16} />}
              title={t('wines:overview.emptyTitle')}
              color="blue"
              variant="light"
              w="100%"
            >
              {t('wines:overview.emptyMessage')}
            </Alert>
            <Button leftSection={<IconPlus size={18} />} onClick={cellarModal.open} size="md">
              {t('wines:form.buttons.addCellar')}
            </Button>
          </Stack>
        </Paper>
      )}

      {!!cellars?.length && (
        <Paper shadow="sm" p="md" withBorder>
          <Group justify="space-between" align="flex-end" wrap="nowrap" gap="md">
            <Group align="flex-end" gap="xs" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
              <Select
                label={t('wines:form.labels.cellar')}
                placeholder={t('wines:form.placeholders.cellar')}
                data={cellars.map(({ id, name }) => ({ value: id, label: name }))}
                value={cellarId}
                onChange={setSelectedId}
                style={{ flex: 1, minWidth: 0, maxWidth: 300 }}
              />
              <ActionIcon
                variant="subtle"
                size="lg"
                onClick={cellarModal.open}
                title={t('wines:form.buttons.addCellar')}
                aria-label={t('wines:form.buttons.addCellar')}
                mb={4}
              >
                <IconPlus size={20} />
              </ActionIcon>
            </Group>
            {summary?.(slots ?? [])}
          </Group>
        </Paper>
      )}

      {cellarId && slots && (
        <>
          <Modal opened={shelfOpened} onClose={shelfModal.close} title={t('wines:overview.addShelf')}>
            <AddShelfForm
              cellarId={cellarId}
              shelf={Math.max(0, ...slots.map((slot) => slot.shelf)) + 1}
              onAdded={shelfModal.close}
            />
          </Modal>
          <EditShelfModal
            cellarId={cellarId}
            shelf={editingShelf}
            slots={slots}
            onClose={() => setEditingShelf(null)}
          />
          <CellarVisualizer
            cellarId={cellarId}
            slots={slots}
            placeMode={placeMode}
            onSlotClick={onSlotClick}
            onAddShelf={shelfModal.open}
            onEditShelf={placeMode ? undefined : setEditingShelf}
          />
        </>
      )}
    </>
  )
}

function AddCellarForm({ onAdded }: { onAdded: (id: string) => void }) {
  const { t } = useTranslation(['wines', 'common'])
  const addCellar = useAddCellar()
  const [name, setName] = useState('')
  return (
    <Stack>
      <TextInput
        label={t('wines:form.labels.cellarName')}
        placeholder={t('wines:form.placeholders.cellarName')}
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        required
      />
      <Button
        onClick={() => {
          if (name.trim()) addCellar.mutate({ name }, { onSuccess: ({ id }) => onAdded(id) })
        }}
        loading={addCellar.isPending}
      >
        {t('common:buttons.save')}
      </Button>
    </Stack>
  )
}

function AddShelfForm({
  cellarId,
  shelf,
  onAdded,
}: {
  cellarId: string
  shelf: number
  onAdded: () => void
}) {
  const { t } = useTranslation(['wines', 'common'])
  const createShelf = useCreateShelf()
  const [rows, setRows] = useState(2)
  const [columns, setColumns] = useState(6)
  const toCount = (value: string | number) => (typeof value === 'number' ? value : 1)
  return (
    <Stack>
      <Text size="sm" c="dimmed">
        {t('wines:overview.shelfRowsColumnsHint')}
      </Text>
      <Group grow>
        <NumberInput
          label={t('wines:overview.rows')}
          min={1}
          max={50}
          value={rows}
          onChange={(value) => setRows(toCount(value))}
        />
        <NumberInput
          label={t('wines:overview.columns')}
          min={1}
          max={50}
          value={columns}
          onChange={(value) => setColumns(toCount(value))}
        />
      </Group>
      <Button
        onClick={() => createShelf.mutate({ cellarId, shelf, rows, columns }, { onSuccess: onAdded })}
        loading={createShelf.isPending}
      >
        {t('common:buttons.save')}
      </Button>
    </Stack>
  )
}
