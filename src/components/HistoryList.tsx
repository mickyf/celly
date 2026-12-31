import type { ReactNode } from 'react'
import { ActionIcon, Group, Paper, Stack, Text, UnstyledButton } from '@mantine/core'
import { IconHistory, IconTrash } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { formatRelativeTime } from '../lib/relativeTime'

interface HistoryListProps {
  title: string
  deleteLabel: string
  entries: { id: string; title: ReactNode; details: string[]; createdAt: number }[]
  activeId: string | null
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  isDeleting: boolean
}

/** Earlier questions to Claude, to look at the answers again for free. */
export function HistoryList({
  title,
  deleteLabel,
  entries,
  activeId,
  onSelect,
  onDelete,
  isDeleting,
}: HistoryListProps) {
  const { i18n } = useTranslation()
  if (entries.length === 0) return null
  return (
    <Stack gap="sm">
      <Group gap="xs">
        <IconHistory size={20} />
        <Text fw={600}>{title}</Text>
      </Group>
      <Stack gap="xs">
        {entries.map((entry) => (
          <Paper
            key={entry.id}
            radius="md"
            withBorder
            style={{ borderColor: activeId === entry.id ? 'var(--mantine-color-grape-4)' : undefined }}
          >
            <Group wrap="nowrap" gap={0}>
              <UnstyledButton p="sm" onClick={() => onSelect(entry.id)} style={{ flex: 1, minWidth: 0 }}>
                <Text size="sm" lineClamp={1}>
                  {entry.title}
                </Text>
                <Text size="xs" c="dimmed">
                  {[formatRelativeTime(entry.createdAt, i18n.language), ...entry.details].join(' · ')}
                </Text>
              </UnstyledButton>
              <ActionIcon
                variant="subtle"
                color="gray"
                size="sm"
                mr="sm"
                aria-label={deleteLabel}
                disabled={isDeleting}
                onClick={() => onDelete(entry.id)}
              >
                <IconTrash size={16} />
              </ActionIcon>
            </Group>
          </Paper>
        ))}
      </Stack>
    </Stack>
  )
}
