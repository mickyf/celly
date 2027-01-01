import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Autocomplete, Button, Group, Paper, SimpleGrid, Stack, Text } from '@mantine/core'
import { IconMap2, IconSparkles } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '../../components/EmptyState'
import { FormActions } from '../../components/FormActions'
import { Page } from '../../components/Page'
import { useGoBack } from '../../hooks/useGoBack'
import { useFindRegions, useSaveRegions } from '../../hooks/useRegions'
import { useWineries } from '../../hooks/useWineries'
import { useWines } from '../../hooks/useWines'
import { knownRegions } from '../../lib/regions'

export const Route = createFileRoute('/wines/regions')({
  component: AddRegions,
})

/** Fills in the region of all wines without one, for the user to check first. */
function AddRegions() {
  const { t } = useTranslation(['wines', 'common'])
  const goBack = useGoBack()
  const { data: wines, isLoading: winesLoading } = useWines()
  const { data: wineries, isLoading: wineriesLoading } = useWineries()
  const findRegions = useFindRegions()
  const saveRegions = useSaveRegions()
  // By wine id; only what the user typed or Claude suggested.
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const wineryNames = useMemo(
    () => new Map(wineries?.map((winery) => [winery.id, winery.name])),
    [wineries],
  )
  const missing = useMemo(
    () =>
      (wines ?? [])
        .filter((wine) => !wine.region)
        .sort((a, b) =>
          `${wineryNames.get(a.winery_id ?? '')} ${a.name}`.localeCompare(
            `${wineryNames.get(b.winery_id ?? '')} ${b.name}`,
          ),
        ),
    [wines, wineryNames],
  )
  const suggestions = useMemo(
    () =>
      knownRegions([
        ...(wines ?? []),
        ...Object.values(drafts).map((region) => ({ region: region.trim() })),
      ]),
    [wines, drafts],
  )
  const entered = Object.fromEntries(
    missing.flatMap(({ id }) => (drafts[id]?.trim() ? [[id, drafts[id].trim()] as const] : [])),
  )
  const enteredCount = Object.keys(entered).length

  const handleFind = () =>
    findRegions.mutate(
      // Whatever the user has entered already stays.
      { wines: missing.filter(({ id }) => !entered[id]), allWines: wines ?? [], wineries: wineries ?? [] },
      { onSuccess: (found) => setDrafts((current) => ({ ...current, ...found })) },
    )

  return (
    <Page
      breadcrumbs={[
        { label: t('common:breadcrumbs.home'), to: '/' },
        { label: t('common:breadcrumbs.myWines'), to: '/wines' },
        { label: t('wines:regions.title') },
      ]}
      title={t('wines:regions.title')}
      subtitle={t('wines:regions.subtitle')}
      isLoading={winesLoading || wineriesLoading}
    >
      {missing.length === 0 ? (
        <EmptyState icon={<IconMap2 size={48} stroke={1.5} />} message={t('wines:regions.allDone')} />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (enteredCount > 0) saveRegions.mutate(entered, { onSuccess: () => goBack({ to: '/wines' }) })
          }}
        >
          <Stack gap="md">
            <Group justify="space-between">
              <Text size="sm" c="dimmed">
                {t('wines:regions.progress', { entered: enteredCount, total: missing.length })}
              </Text>
              <Button
                variant="light"
                leftSection={<IconSparkles size={18} />}
                onClick={handleFind}
                loading={findRegions.isPending}
                disabled={enteredCount === missing.length}
              >
                {t('wines:regions.find')}
              </Button>
            </Group>
            <Paper shadow="sm" p="lg" radius="md" withBorder>
              <Stack gap="md">
                {missing.map((wine) => {
                  const name = `${wine.name}${wine.vintage ? ` (${wine.vintage})` : ''}`
                  return (
                    <SimpleGrid key={wine.id} type="container" cols={{ base: 1, '450px': 2 }} spacing="xs">
                      <div>
                        <Text size="sm" fw={600}>
                          {name}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {wineryNames.get(wine.winery_id ?? '')}
                        </Text>
                      </div>
                      <Autocomplete
                        aria-label={`${t('wines:form.labels.region')}: ${name}`}
                        placeholder={t('wines:form.placeholders.region')}
                        data={suggestions}
                        maxLength={60}
                        value={drafts[wine.id] ?? ''}
                        onChange={(region) => setDrafts((current) => ({ ...current, [wine.id]: region }))}
                        disabled={findRegions.isPending}
                      />
                    </SimpleGrid>
                  )
                })}
              </Stack>
            </Paper>
            <FormActions
              submitLabel={t('wines:regions.save', { count: enteredCount })}
              onCancel={() => goBack({ to: '/wines' })}
              isLoading={saveRegions.isPending}
            />
          </Stack>
        </form>
      )}
    </Page>
  )
}
