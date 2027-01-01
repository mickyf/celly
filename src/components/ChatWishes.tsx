import { Button, Group, Stack, Text } from '@mantine/core'
import { IconBookmarkPlus, IconCheck } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useWishList, useWishListActions } from '../hooks/useWishList'
import { findWishes, type ChatTurn } from '../lib/wineChat'

/** Buttons that put the wines Claude suggests buying on the wish list, and take them off again. */
export function ChatWishes({ turn }: { turn: ChatTurn }) {
  const wishes = findWishes(turn.answer)
  return wishes.length > 0 ? <WishButtons wishes={wishes} question={turn.question} /> : null
}

function WishButtons({ wishes, question }: { wishes: string[]; question: string }) {
  const { t } = useTranslation('chat')
  const { items, isLoaded } = useWishList()
  const { add, remove, isPending } = useWishListActions()

  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed" fw={600}>
        {t('wishes.add')}
      </Text>
      <Group gap="xs">
        {wishes.map((wine) => {
          const listed = items.find((item) => item.wine.toLowerCase() === wine.toLowerCase())
          return (
            <Button
              key={wine}
              size="compact-sm"
              variant={listed ? 'light' : 'default'}
              leftSection={listed ? <IconCheck size={16} /> : <IconBookmarkPlus size={16} />}
              title={t(listed ? 'wishes.listed' : 'wishes.add')}
              aria-label={`${t(listed ? 'wishes.listed' : 'wishes.add')}: ${wine}`}
              aria-pressed={!!listed}
              disabled={!isLoaded || isPending}
              onClick={() => (listed ? remove(listed) : add(wine, 'chat', t('wishes.origin', { question: question || t('photos.alt') })))}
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
