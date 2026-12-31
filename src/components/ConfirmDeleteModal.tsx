import { Button, Group, Modal, Stack, Text } from '@mantine/core'
import { useTranslation } from 'react-i18next'

interface ConfirmDeleteModalProps {
  opened: boolean
  onClose: () => void
  onConfirm: () => void
  message: string
  title?: string
  isLoading?: boolean
}

export function ConfirmDeleteModal({
  opened,
  onClose,
  onConfirm,
  message,
  title,
  isLoading,
}: ConfirmDeleteModalProps) {
  const { t } = useTranslation('common')
  return (
    <Modal opened={opened} onClose={onClose} title={title ?? t('confirmDelete.title')} centered>
      <Stack>
        <Text>{message}</Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t('confirmDelete.cancel')}
          </Button>
          <Button color="red" onClick={onConfirm} loading={isLoading}>
            {t('confirmDelete.delete')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
