import type { ReactNode } from 'react'
import { Button, Group, Stack } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useGoBack } from '../hooks/useGoBack'
import { Breadcrumb, type BreadcrumbItem } from './Breadcrumb'

interface PageHeaderProps {
  breadcrumbs: BreadcrumbItem[]
  /** Defaults to where the user came from, or the parent breadcrumb. */
  onBack?: () => void
  title?: ReactNode
  actions?: ReactNode
}

export function PageHeader({ breadcrumbs, onBack, title, actions }: PageHeaderProps) {
  const { t } = useTranslation('common')
  const goBack = useGoBack()

  const handleBack = () => {
    const parent = breadcrumbs[breadcrumbs.length - 2]
    goBack({ to: (parent?.to ?? '/') as never, search: parent?.search as never })
  }

  return (
    <Stack gap="xs">
      <Button
        variant="subtle"
        leftSection={<IconArrowLeft size={20} />}
        onClick={onBack ?? handleBack}
        pl={0}
        style={{ alignSelf: 'flex-start' }}
      >
        {t('buttons.back')}
      </Button>

      <Breadcrumb items={breadcrumbs} />

      {title && (
        <Group justify="space-between" mt="sm">
          {title}
          {actions}
        </Group>
      )}
    </Stack>
  )
}
