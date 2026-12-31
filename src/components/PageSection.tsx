import type { ReactNode } from 'react'
import { Button, Center, Group, Loader, Title } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'

interface PageSectionProps {
  title: string
  addLabel: string
  onAdd: () => void
  isLoading: boolean
  children: ReactNode
}

/** A list below a detail page: title, button to add an entry, loading state. */
export function PageSection({ title, addLabel, onAdd, isLoading, children }: PageSectionProps) {
  return (
    <section>
      <Group justify="space-between" mb="md">
        <Title order={2}>{title}</Title>
        <Button leftSection={<IconPlus size={20} />} onClick={onAdd}>
          {addLabel}
        </Button>
      </Group>
      {isLoading ? (
        <Center py="xl">
          <Loader />
        </Center>
      ) : (
        children
      )}
    </section>
  )
}
