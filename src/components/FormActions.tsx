import { Button, Group } from '@mantine/core'
import { useTranslation } from 'react-i18next'

interface FormActionsProps {
  submitLabel: string
  onCancel?: () => void
  cancelLabel?: string
  isLoading?: boolean
}

/** Cancel and submit, sticking to the bottom of a form. */
export function FormActions({ submitLabel, onCancel, cancelLabel, isLoading }: FormActionsProps) {
  const { t } = useTranslation('common')
  return (
    <Group
      justify="flex-end"
      wrap="nowrap"
      gap="xs"
      p="md"
      style={{
        position: 'sticky',
        bottom: 0,
        backgroundColor: 'var(--mantine-color-body)',
        borderTop: '1px solid var(--mantine-color-default-border)',
        zIndex: 100,
      }}
    >
      {onCancel && (
        <Button variant="default" onClick={onCancel}>
          {cancelLabel ?? t('buttons.cancel')}
        </Button>
      )}
      <Button type="submit" loading={isLoading}>
        {submitLabel}
      </Button>
    </Group>
  )
}
