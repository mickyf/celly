import { Button, Group, Stack, Text } from '@mantine/core'
import { IconBookmarkPlus, IconCheck } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useAddBuyingRequest, useBuyingRequests, useDeleteBuyingRequest } from '../hooks/useBuyingIdeas'
import type { BuyingRequest } from '../lib/buyingIdeas'
import { findWishes, type ChatTurn } from '../lib/wineChat'

/** Buttons that put the wines Claude suggests buying on the wish list, and take them off again. */
export function ChatWishes({ turn }: { turn: ChatTurn }) {
  const wishes = findWishes(turn.answer)
  return wishes.length > 0 ? <WishButtons wishes={wishes} question={turn.question} /> : null
}

function WishButtons({ wishes, question }: { wishes: string[]; question: string }) {
  const { t } = useTranslation('chat')
  const { data: requests } = useBuyingRequests()
  const add = useAddBuyingRequest()
  const remove = useDeleteBuyingRequest()
  const isPending = add.isPending || remove.isPending

  const findOnList = (wine: string): BuyingRequest | undefined =>
    requests?.find(({ ideas }) =>
      ideas.some((idea) => idea.verdict === 'interested' && idea.wine.toLowerCase() === wine.toLowerCase()),
    )

  const handleAdd = (wine: string) =>
    add.mutate({
      id: null,
      mode: 'chat',
      wish: { wineTypes: [], priceLevels: [] },
      createdAt: Date.now(),
      ideas: [
        { id: null, wine, explanation: t('wishes.origin', { question }), known: null, verdict: 'interested', note: '' },
      ],
    })

  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed" fw={600}>
        {t('wishes.add')}
      </Text>
      <Group gap="xs">
        {wishes.map((wine) => {
          const listed = findOnList(wine)
          return (
            <Button
              key={wine}
              size="compact-sm"
              variant={listed ? 'light' : 'default'}
              leftSection={listed ? <IconCheck size={16} /> : <IconBookmarkPlus size={16} />}
              title={t(listed ? 'wishes.listed' : 'wishes.add')}
              aria-label={`${t(listed ? 'wishes.listed' : 'wishes.add')}: ${wine}`}
              aria-pressed={!!listed}
              // Ideas from the buying page are managed there.
              disabled={!requests || isPending || (listed && listed.mode !== 'chat')}
              onClick={() => (listed?.id ? remove.mutate(listed.id) : handleAdd(wine))}
              maw="100%"
            >
              {wine}
            </Button>
          )
        })}
      </Group>
    </Stack>
  )
}
