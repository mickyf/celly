import type { ReactNode } from 'react'
import { Center, Container, Group, Loader, Stack, Text, Title, type MantineSize } from '@mantine/core'
import type { BreadcrumbItem } from './Breadcrumb'
import { PageHeader } from './PageHeader'

interface PageProps {
  breadcrumbs: BreadcrumbItem[]
  title: string
  subtitle?: ReactNode
  /** Shown beside the title. */
  badge?: ReactNode
  actions?: ReactNode
  /** Only for steps within a page; otherwise "back" already does the right thing. */
  onBack?: () => void
  size?: MantineSize
  isLoading?: boolean
  /** Shown instead of the page, once loading is over. */
  notFound?: string | false
  children?: ReactNode
}

/** Frame of every page below a list: width, header, loading and "not found". */
export function Page({
  breadcrumbs,
  title,
  subtitle,
  badge,
  actions,
  onBack,
  size = 'md',
  isLoading = false,
  notFound = false,
  children,
}: PageProps) {
  if (isLoading) {
    return (
      <Center h="50vh">
        <Loader size="lg" />
      </Center>
    )
  }

  return (
    <Container size={size}>
      <Stack gap="xl">
        <PageHeader
          breadcrumbs={breadcrumbs}
          onBack={onBack}
          title={
            <div>
              <Group gap="sm">
                <Title order={1}>{notFound || title}</Title>
                {!notFound && badge}
              </Group>
              {!notFound && subtitle && (
                <Text c="dimmed" size="lg">
                  {subtitle}
                </Text>
              )}
            </div>
          }
          actions={!notFound && actions}
        />
        {!notFound && children}
      </Stack>
    </Container>
  )
}
