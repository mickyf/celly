import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import {
  Anchor,
  Badge,
  Button,
  Checkbox,
  Container,
  Group,
  Loader,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { IconBottle, IconCompass, IconListCheck, IconSparkles } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { ChipSelect } from '../components/ChipSelect'
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal'
import { HistoryList } from '../components/HistoryList'
import { ThumbRating } from '../components/ThumbRating'
import { getPriceLevelOptions, type PriceLevel } from '../constants/priceLevels'
import { getWineTypeLabel, type WineType } from '../constants/wineTypes'
import {
  useAddBuyingRequest,
  useAskBuyingIdeas,
  useBuyingRequests,
  useDeleteBuyingRequest,
  useJudgeBuyingIdea,
} from '../hooks/useBuyingIdeas'
import {
  BUYING_MODES,
  isAnyWine,
  toWishList,
  type BuyingIdea,
  type BuyingMode,
  type BuyingRequest,
  type BuyingWish,
} from '../lib/buyingIdeas'
import { formatRelativeTime } from '../lib/relativeTime'

export const Route = createFileRoute('/buying')({
  component: BuyingPage,
})

/** The types worth choosing between; without a choice all of them count. */
const TYPE_CHOICES: WineType[] = ['red', 'white', 'sparkling']
const MODE_ICONS = { refill: IconBottle, discover: IconCompass }
const SHOWN_REQUESTS = 20

function BuyingPage() {
  const { t, i18n } = useTranslation(['buying', 'wines', 'pairing', 'common'])
  const { data: history = [], isLoading } = useBuyingRequests()
  const askIdeas = useAskBuyingIdeas()
  const addRequest = useAddBuyingRequest()
  const deleteRequest = useDeleteBuyingRequest()

  const [wineTypes, setWineTypes] = useState<WineType[]>([])
  const [priceLevels, setPriceLevels] = useState<PriceLevel[]>([])
  const [askingFor, setAskingFor] = useState<BuyingMode | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  // An answer that isn't in the history, because it is empty or couldn't be saved.
  const [unsaved, setUnsaved] = useState<BuyingRequest | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const answers = history.filter((request) => request.mode !== 'chat')
  const active = answers.find((request) => request.id === activeId) ?? unsaved
  const priceOptions = getPriceLevelOptions(t)
  const describeWish = (wish: BuyingWish) => [
    ...wish.wineTypes.map((type) => getWineTypeLabel(t, type)),
    ...priceOptions.filter(({ value }) => wish.priceLevels.includes(value)).map(({ label }) => label),
  ]

  const show = (request: BuyingRequest | null) => {
    setActiveId(request?.id ?? null)
    setUnsaved(request?.id === null ? request : null)
  }

  const handleAsk = async (mode: BuyingMode) => {
    setAskingFor(mode)
    try {
      const request = await askIdeas.mutateAsync({ mode, wish: { wineTypes, priceLevels }, history })
      show(request)
      if (request.ideas.length > 0) show(await addRequest.mutateAsync(request))
    } catch {
      // Handled in mutation onError. An answer that couldn't be saved stays visible.
    } finally {
      setAskingFor(null)
    }
  }

  const handleSelect = (id: string) => {
    const request = history.find((entry) => entry.id === id)
    if (!request) return
    setWineTypes(request.wish.wineTypes)
    setPriceLevels(request.wish.priceLevels)
    show(request)
  }

  return (
    <Container size="md">
      <Stack gap="xl">
        <div>
          <Title order={1}>{t('buying:title')}</Title>
          <Text c="dimmed" size="lg">
            {t('buying:subtitle')}
          </Text>
        </div>

        <Paper shadow="sm" p="xl" radius="md" withBorder>
          <Stack gap="md">
            <ChipSelect
              label={t('buying:form.wineTypes.label')}
              description={t('buying:form.wineTypes.description')}
              options={TYPE_CHOICES.map((type) => ({ value: type, label: getWineTypeLabel(t, type) }))}
              value={wineTypes}
              onChange={setWineTypes}
            />
            <ChipSelect
              label={t('buying:form.priceLevels.label')}
              description={t('buying:form.priceLevels.description')}
              options={priceOptions}
              value={priceLevels}
              onChange={setPriceLevels}
            />
            <SimpleGrid type="container" cols={{ base: 1, '450px': 2 }} spacing="md" mt="xs">
              {BUYING_MODES.map((mode) => {
                const Icon = MODE_ICONS[mode]
                return (
                  <Stack key={mode} gap={4}>
                    <Button
                      size="md"
                      leftSection={<Icon size={20} />}
                      onClick={() => handleAsk(mode)}
                      loading={askingFor === mode}
                      disabled={isLoading || askingFor !== null}
                    >
                      {t(`buying:modes.${mode}.title`)}
                    </Button>
                    <Text size="xs" c="dimmed" ta="center">
                      {t(`buying:modes.${mode}.description`)}
                    </Text>
                  </Stack>
                )
              })}
            </SimpleGrid>
            {askIdeas.isPending && (
              <Group gap="sm" role="status">
                <Loader size="sm" />
                <Text size="sm" c="dimmed">
                  {t('buying:asking')}
                </Text>
              </Group>
            )}
          </Stack>
        </Paper>

        {active && (
          <Stack gap="md">
            <Group justify="space-between">
              <Group gap="sm">
                <IconSparkles size={24} stroke={1.5} />
                <Text size="lg" fw={700}>
                  {t(`buying:modes.${active.mode}.title`)}
                </Text>
              </Group>
              <Badge variant="light" color="gray">
                {formatRelativeTime(active.createdAt, i18n.language)}
              </Badge>
            </Group>
            {!isAnyWine(active.wish) && (
              <Text size="sm" c="dimmed">
                {describeWish(active.wish).join(' · ')}
              </Text>
            )}
            {active.ideas.length === 0 && (
              <Text>{t(isAnyWine(active.wish) ? 'buying:nothing' : 'buying:nothingForWish')}</Text>
            )}
            {active.ideas.map((idea) => (
              <IdeaCard key={idea.id ?? idea.wine} idea={idea} />
            ))}
          </Stack>
        )}

        <WishList ideas={toWishList(history)} />

        <HistoryList
          title={t('buying:history.title')}
          deleteLabel={t('buying:history.delete')}
          entries={answers.slice(0, SHOWN_REQUESTS).map((request) => ({
            id: request.id!,
            title: `${t(`buying:modes.${request.mode}.title`)}: ${request.ideas.map((idea) => idea.wine).join(', ')}`,
            details: describeWish(request.wish),
            createdAt: request.createdAt,
          }))}
          activeId={activeId}
          onSelect={handleSelect}
          onDelete={setDeletingId}
          isDeleting={deleteRequest.isPending}
        />
      </Stack>

      <ConfirmDeleteModal
        opened={deletingId !== null}
        onClose={() => setDeletingId(null)}
        onConfirm={() =>
          deletingId && deleteRequest.mutate(deletingId, { onSuccess: () => setDeletingId(null) })
        }
        message={t('buying:history.confirmDelete')}
        isLoading={deleteRequest.isPending}
      />
    </Container>
  )
}

function IdeaCard({ idea }: { idea: BuyingIdea }) {
  const { t } = useTranslation('buying')
  const judge = useJudgeBuyingIdea()
  const { id, wine, explanation, known, verdict, note } = idea
  return (
    <Paper shadow="sm" p="lg" radius="md" withBorder>
      <Stack gap="sm">
        <div>
          {known ? (
            <Anchor component={Link} to="/wines/$id" params={{ id: known.wineId } as never} fw={600}>
              {wine}
            </Anchor>
          ) : (
            <Text fw={600}>{wine}</Text>
          )}
          {known && (
            <Text size="xs" c="dimmed">
              {[
                t('known.left', { count: known.left }),
                t('known.drunk', { count: known.drunk }),
                ...(known.rating === null ? [] : [t('known.stars', { count: known.rating })]),
              ].join(' · ')}
            </Text>
          )}
        </div>
        <Text size="sm" style={{ lineHeight: 1.6 }}>
          {explanation}
        </Text>
        {id && (
          <ThumbRating
            value={verdict && { up: verdict !== 'rejected', note }}
            onChange={(value) =>
              judge.mutate({
                id,
                // A new remark doesn't put a bought wine back on the list.
                verdict: value && (value.up ? (verdict === 'done' ? 'done' : 'interested') : 'rejected'),
                note: value?.note ?? '',
              })
            }
            labels={{
              up: t('verdict.interested'),
              down: t('verdict.rejected'),
              note: t('verdict.note'),
              notePlaceholder: t('verdict.notePlaceholder'),
            }}
            isLoading={judge.isPending}
          />
        )}
      </Stack>
    </Paper>
  )
}

function WishList({ ideas }: { ideas: (BuyingIdea & { id: string })[] }) {
  const { t } = useTranslation('buying')
  const judge = useJudgeBuyingIdea()
  if (ideas.length === 0) return null
  return (
    <Paper shadow="sm" p="lg" radius="md" withBorder>
      <Stack gap="md">
        <Group gap="xs">
          <IconListCheck size={20} />
          <Title order={3} size="h4">
            {t('wishList.title')}
          </Title>
        </Group>
        <Text size="sm" c="dimmed">
          {t('wishList.description')}
        </Text>
        {ideas.map(({ id, wine, explanation, note }) => (
          <Checkbox
            key={id}
            checked={false}
            disabled={judge.isPending}
            onChange={() => judge.mutate({ id, verdict: 'done', note })}
            label={wine}
            description={note || explanation}
          />
        ))}
      </Stack>
    </Paper>
  )
}
