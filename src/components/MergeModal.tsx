import { useState } from 'react'
import { Button, Group, Modal, Select, Stack, Text } from '@mantine/core'
import { useTranslation } from 'react-i18next'

interface MergeModalProps {
  /** Whose texts to show. */
  namespace: 'wines' | 'wineries'
  opened: boolean
  onClose: () => void
  /** Description of the record that will be merged into another one and deleted. */
  source: string
  targets: { value: string; label: string }[]
  onMerge: (targetId: string) => void
  isLoading: boolean
}

/** Lets the user pick the record to merge a duplicate into. */
export function MergeModal({ opened, onClose, namespace, ...content }: MergeModalProps) {
  const { t } = useTranslation(['wines', 'wineries'])
  return (
    <Modal opened={opened} onClose={onClose} title={t(`${namespace}:merge.title`)} centered size="lg">
      {/* Unmounted when closed, so the next merge starts without a target. */}
      <MergeForm namespace={namespace} onClose={onClose} {...content} />
    </Modal>
  )
}

function MergeForm({
  namespace,
  onClose,
  source,
  targets,
  onMerge,
  isLoading,
}: Omit<MergeModalProps, 'opened'>) {
  const { t } = useTranslation(['wines', 'wineries', 'common'])
  const [targetId, setTargetId] = useState<string | null>(null)
  return (
    <Stack>
      <Text size="sm" c="dimmed">
        {t(`${namespace}:merge.description`)}
      </Text>
      <Text size="sm">
        <strong>{t(`${namespace}:merge.source`)}:</strong> {source}
      </Text>
      <Select
        label={t(`${namespace}:merge.targetLabel`)}
        placeholder={t(`${namespace}:merge.targetPlaceholder`)}
        data={targets}
        value={targetId}
        onChange={setTargetId}
        searchable
        required
      />
      <Text size="xs" c="dimmed">
        {t(`${namespace}:merge.warning`)}
      </Text>
      <Group justify="flex-end">
        <Button variant="default" onClick={onClose}>
          {t('common:buttons.cancel')}
        </Button>
        <Button
          color="blue"
          onClick={() => targetId && onMerge(targetId)}
          loading={isLoading}
          disabled={!targetId}
        >
          {t(`${namespace}:merge.confirmButton`)}
        </Button>
      </Group>
    </Stack>
  )
}
