import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import {
  Anchor,
  Container,
  Title,
  Text,
  Textarea,
  Button,
  Stack,
  Paper,
  Badge,
  Group,
  Progress,
  Alert,
  Loader,
  Center,
  ActionIcon,
  Divider,
  Input,
  SegmentedControl,
} from '@mantine/core'
import {
  IconChefHat,
  IconSparkles,
  IconInfoCircle,
  IconBottle,
  IconArrowRight,
  IconRefresh,
  IconShoppingCart,
} from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { useWines } from '../hooks/useWines'
import { useFoodPairing } from '../hooks/useFoodPairing'
import { useTastingNotes } from '../hooks/useTastingNotes'
import { useWineries } from '../hooks/useWineries'
import { useTranslation } from 'react-i18next'
import { getWineTypeLabel, getWineTypeOptions, type WineType } from '../constants/wineTypes'
import { selectPairableWines, toPairingWines } from '../lib/pairableWines'
import { getPriceLevelLabel, getPriceLevelOptions, type PriceLevel } from '../constants/priceLevels'
import { ChipSelect } from '../components/ChipSelect'
import { HistoryList } from '../components/HistoryList'
import { formatRelativeTime } from '../lib/relativeTime'
import { PairingRating } from '../components/PairingRating'
import { useAddPairing, useDeletePairing, usePairings, useRatePairing } from '../hooks/usePairings'
import { useTasteProfile } from '../hooks/useTasteProfile'
import { BOTTLE_COUNTS, findCachedPairing, type Pairing } from '../lib/pairingHistory'
import { countNewRatings, RATINGS_FOR_UPDATE } from '../lib/tasteProfile'

export const Route = createFileRoute('/pairing')({
  component: FoodPairing,
})

const formatBottles = (count: number) =>
  count === BOTTLE_COUNTS.at(-1) ? `${count}+` : String(count)

function FoodPairing() {
  const { t, i18n } = useTranslation(['pairing', 'common', 'wines'])
  const navigate = useNavigate()
  const [menu, setMenu] = useState('')
  const [wineTypes, setWineTypes] = useState<WineType[]>([])
  const [priceLevels, setPriceLevels] = useState<PriceLevel[]>([])
  const [bottles, setBottles] = useState(1)
  const [activeId, setActiveId] = useState<string | null>(null)
  // An answer that isn't in the history, because saving is under way or failed.
  const [unsaved, setUnsaved] = useState<Pairing | null>(null)
  const [resultsFromCache, setResultsFromCache] = useState(false)

  const { data: wines, isLoading: winesLoading } = useWines()
  const { data: wineries, isLoading: wineriesLoading } = useWineries()
  const { data: tastingNotes, isLoading: notesLoading } = useTastingNotes()
  const { data: history = [], isLoading: historyLoading } = usePairings()
  const { profile, isLoading: profileLoading } = useTasteProfile()
  const pairingMutation = useFoodPairing()
  const addPairing = useAddPairing()
  const ratePairing = useRatePairing()
  const deletePairing = useDeletePairing()

  const activeEntry = history.find((entry) => entry.id === activeId) ?? unsaved

  const pairableWines = useMemo(
    () => selectPairableWines(wines ?? [], wineTypes),
    [wines, wineTypes],
  )

  const show = (entry: Pairing | null, fromCache = false) => {
    setActiveId(entry?.id ?? null)
    setUnsaved(entry?.id === null ? entry : null)
    setResultsFromCache(fromCache)
  }

  const handleGetPairing = async (force = false) => {
    const question = {
      menu,
      wineIds: pairableWines.map((w) => w.id),
      wineTypes,
      priceLevels,
      bottles,
      language: i18n.language as 'en' | 'de-CH',
    }

    if (!force) {
      const cached = findCachedPairing(history, question)
      if (cached) {
        show(cached, true)
        return
      }
    }

    try {
      const { recommendations, purchaseSuggestions = [] } = await pairingMutation.mutateAsync({
        menu,
        wines: toPairingWines(pairableWines, wineries ?? [], tastingNotes ?? []),
        wineTypes,
        priceLevels,
        bottles,
        tasteProfile: profile?.text ?? null,
        language: question.language,
      })
      const answer = { ...question, recommendations, purchaseSuggestions }
      show({ ...answer, id: null, ratings: {}, createdAt: Date.now() })
      show(await addPairing.mutateAsync(answer))
    } catch {
      // Handled in mutation onError. An answer that couldn't be saved stays visible.
    }
  }

  const handleReplay = (entry: Pairing) => {
    setMenu(entry.menu)
    setWineTypes(entry.wineTypes)
    setPriceLevels(entry.priceLevels)
    setBottles(entry.bottles)
    show(entry)
  }

  const recommendations = activeEntry?.recommendations ?? []
  const purchaseSuggestions = activeEntry?.purchaseSuggestions ?? []
  const newRatings = countNewRatings(profile, history, tastingNotes ?? [])
  const profileHint = !profile ? 'create' : newRatings >= RATINGS_FOR_UPDATE ? 'update' : null
  const canAsk = menu.trim() !== '' && !pairingMutation.isPending

  if (winesLoading || wineriesLoading || notesLoading || historyLoading || profileLoading) {
    return (
      <Center h={400}>
        <Loader size="lg" />
      </Center>
    )
  }

  if (!wines || wines.length === 0) {
    return (
      <Container size="md">
        <Stack gap="xl">
          <div>
            <Title order={1}>{t('pairing:title')}</Title>
            <Text c="dimmed" size="lg">
              {t('pairing:subtitle')}
            </Text>
          </div>

          <Alert
            variant="light"
            color="blue"
            title={t('pairing:emptyState.title')}
            icon={<IconInfoCircle />}
          >
            <Stack gap="sm">
              <Text size="sm">
                {t('pairing:emptyState.message')}
              </Text>
              <Button
                size="sm"
                leftSection={<IconBottle size={16} />}
                onClick={() => navigate({ to: '/wines/add' })}
              >
                {t('pairing:buttons.addFirstWine')}
              </Button>
            </Stack>
          </Alert>
        </Stack>
      </Container>
    )
  }

  return (
    <Container size="md">
      <Stack gap="xl">
        <div>
          <Title order={1}>{t('pairing:title')}</Title>
          <Text c="dimmed" size="lg">
            {t('pairing:subtitle')}
          </Text>
        </div>

        <Paper shadow="sm" p="xl" radius="md" withBorder>
          <Stack>
            <Textarea
              label={t('pairing:form.label')}
              placeholder={t('pairing:form.placeholder')}
              description={t('pairing:form.description')}
              minRows={4}
              value={menu}
              onChange={(e) => setMenu(e.currentTarget.value)}
            />
            <ChipSelect
              label={t('pairing:form.wineTypes.label')}
              description={t('pairing:form.wineTypes.description')}
              options={getWineTypeOptions(t)}
              value={wineTypes}
              onChange={setWineTypes}
            />
            <ChipSelect
              label={t('pairing:form.priceLevel.label')}
              description={t('pairing:form.priceLevel.description')}
              options={getPriceLevelOptions(t)}
              value={priceLevels}
              onChange={setPriceLevels}
            />
            <Input.Wrapper
              label={t('pairing:form.bottles.label')}
              description={t('pairing:form.bottles.description')}
              labelElement="div"
            >
              <SegmentedControl
                mt="xs"
                display="flex"
                w="fit-content"
                aria-label={t('pairing:form.bottles.label')}
                data={BOTTLE_COUNTS.map((count) => ({
                  value: String(count),
                  label: formatBottles(count),
                }))}
                value={String(bottles)}
                onChange={(value) => setBottles(Number(value))}
              />
            </Input.Wrapper>
            <Group gap="xs">
              <Button
                leftSection={
                  pairingMutation.isPending ? (
                    <Loader size={20} color="white" />
                  ) : (
                    <IconSparkles size={20} />
                  )
                }
                disabled={!canAsk}
                size="lg"
                onClick={() => handleGetPairing(false)}
                loading={pairingMutation.isPending}
                style={{ flex: 1 }}
              >
                {pairingMutation.isPending ? t('pairing:buttons.analyzing') : t('pairing:buttons.getPairing')}
              </Button>
              {activeEntry && (
                <ActionIcon
                  variant="light"
                  size="xl"
                  onClick={() => handleGetPairing(true)}
                  disabled={!canAsk}
                  aria-label={t('pairing:buttons.refresh')}
                  title={t('pairing:buttons.refresh')}
                >
                  <IconRefresh size={20} />
                </ActionIcon>
              )}
            </Group>

            <Text size="sm" c="dimmed">
              {t('pairing:wineCount', { count: pairableWines.length })}
            </Text>
            {profileHint && (
              <Text size="sm" c="dimmed">
                {t(`pairing:tasteProfile.${profileHint}`, { count: newRatings })}{' '}
                <Anchor component={Link} to="/settings" size="sm">
                  {t('pairing:tasteProfile.link')}
                </Anchor>
              </Text>
            )}
          </Stack>
        </Paper>

        {(recommendations.length > 0 || purchaseSuggestions.length > 0) && (
          <Stack gap="md">
            <Group justify="space-between" align="flex-start">
              <Group>
                <IconChefHat size={24} stroke={1.5} />
                <Text size="lg" fw={700}>
                  {t('pairing:results.title')}
                </Text>
              </Group>
              {activeEntry && (
                <Badge variant="light" color={resultsFromCache ? 'blue' : 'gray'}>
                  {resultsFromCache
                    ? t('pairing:cache.fromCache')
                    : formatRelativeTime(activeEntry.createdAt, i18n.language)}
                </Badge>
              )}
            </Group>

            {recommendations.map((rec) => (
              <Paper key={rec.wineId} shadow="sm" p="xl" radius="md" withBorder>
                <Stack gap="md">
                  <Group justify="space-between" align="flex-start">
                    <div style={{ flex: 1 }}>
                      <Group gap="sm" mb="xs">
                        <Badge size="lg" variant="filled" color="grape">
                          {t('pairing:results.rank', { rank: rec.rank })}
                        </Badge>
                        <Badge size="lg" variant="light" color="green">
                          {t('pairing:results.match', { score: rec.pairingScore })}
                        </Badge>
                        <StockBadge
                          count={wines.find((wine) => wine.id === rec.wineId)?.quantity ?? 0}
                          needed={activeEntry?.bottles ?? 1}
                        />
                      </Group>
                      <Title order={3}>
                        {rec.wineName}
                        {rec.vintage && ` (${rec.vintage})`}
                      </Title>
                      {rec.grapes.length > 0 && (
                        <Group gap="xs" mt="xs">
                          {rec.grapes.map((grape, idx) => (
                            <Badge key={idx} variant="light" size="sm">
                              {grape}
                            </Badge>
                          ))}
                        </Group>
                      )}
                    </div>
                    <Button
                      variant="light"
                      size="sm"
                      rightSection={<IconArrowRight size={16} />}
                      onClick={() =>
                        navigate({ to: '/wines/$id', params: { id: rec.wineId } })
                      }
                    >
                      {t('pairing:buttons.viewWine')}
                    </Button>
                  </Group>

                  <Progress value={rec.pairingScore} color="grape" size="sm" />

                  <Paper bg="gray.0" p="md" radius="sm">
                    <Text size="sm" fw={600} mb="xs">
                      {t('pairing:results.whyLabel')}
                    </Text>
                    <Text size="sm" style={{ lineHeight: 1.6 }}>
                      {rec.explanation}
                    </Text>
                  </Paper>

                  {activeEntry?.id && (
                    <PairingRating
                      key={activeEntry.id}
                      rating={activeEntry.ratings[rec.wineId]}
                      isLoading={ratePairing.isPending}
                      onRate={(rating) =>
                        ratePairing.mutate({
                          pairing: { ...activeEntry, id: activeEntry.id! },
                          wineId: rec.wineId,
                          rating,
                        })
                      }
                    />
                  )}
                </Stack>
              </Paper>
            ))}

            {purchaseSuggestions.length > 0 && (
              <Paper shadow="sm" p="xl" radius="md" withBorder>
                <Stack gap="md">
                  <Group gap="sm" wrap="nowrap">
                    <IconShoppingCart size={24} stroke={1.5} />
                    <div>
                      <Title order={3}>{t('pairing:purchase.title')}</Title>
                      <Text size="sm" c="dimmed">
                        {t('pairing:purchase.description')}
                      </Text>
                    </div>
                  </Group>
                  {purchaseSuggestions.map((suggestion) => (
                    <div key={suggestion.wine}>
                      <Text fw={600}>{suggestion.wine}</Text>
                      <Text size="sm" style={{ lineHeight: 1.6 }}>
                        {suggestion.explanation}
                      </Text>
                    </div>
                  ))}
                </Stack>
              </Paper>
            )}

            <Button variant="subtle" onClick={() => show(null)}>
              {t('pairing:buttons.clearResults')}
            </Button>
          </Stack>
        )}

        {history.length > 0 && (
          <>
            <Divider />
            <HistoryList
              title={t('pairing:history.title')}
              deleteLabel={t('pairing:history.delete')}
              entries={history.map((entry) => ({
                id: entry.id!,
                title: entry.menu,
                details: [
                  ...entry.wineTypes.map((type) => getWineTypeLabel(t, type)),
                  ...entry.priceLevels.map((level) => getPriceLevelLabel(t, level)),
                  ...(entry.bottles > 1
                    ? [t('pairing:history.bottles', { bottles: formatBottles(entry.bottles) })]
                    : []),
                ],
                createdAt: entry.createdAt,
              }))}
              activeId={activeEntry?.id ?? null}
              onSelect={(id) => {
                const entry = history.find((candidate) => candidate.id === id)
                if (entry) handleReplay(entry)
              }}
              onDelete={(id) => deletePairing.mutate(id)}
              isDeleting={deletePairing.isPending}
            />
          </>
        )}
      </Stack>
    </Container>
  )
}

/** From the stock of today, not from the answer. */
function StockBadge({ count, needed }: { count: number; needed: number }) {
  const { t } = useTranslation('pairing')
  const enough = count >= needed
  return (
    <Badge size="lg" variant="light" color={enough ? 'gray' : 'orange'}>
      {t(enough ? 'results.stock' : 'results.stockShort', { count })}
    </Badge>
  )
}
