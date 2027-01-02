import { useState } from 'react'
import { Anchor, Badge, Button, Card, Group, SimpleGrid, Stack, Text, TextInput } from '@mantine/core'
import { IconArrowBackUp, IconBottle, IconCheck, IconTrash } from '@tabler/icons-react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useWishListActions } from '../hooks/useWishList'
import { isAnswer, type WishListItem } from '../lib/buyingIdeas'
import { formatRelativeTime } from '../lib/relativeTime'

/** Wines to buy as cards, in the same look as the wines and wineries. */
export function WishListGrid({ items }: { items: WishListItem[] }) {
  return (
    <SimpleGrid type="container" cols={{ base: 1, '450px': 2, '670px': 3 }} spacing="lg">
      {items.map((item) => (
        <WishCard key={item.id} item={item} />
      ))}
    </SimpleGrid>
  )
}

function WishCard({ item }: { item: WishListItem }) {
  const { t, i18n } = useTranslation('buying')
  const navigate = useNavigate()
  const { remove, putBack, markBought, setNote, isPending } = useWishListActions()
  const { known, wine, explanation } = item

  // A wine from the cellar gets more bottles, any other one is new.
  const openCellar = () =>
    known
      ? navigate({ to: '/wines/$id', params: { id: known.wineId } })
      : navigate({ to: '/wines/add', search: { name: wine } })

  return (
    <Card shadow="sm" padding="lg" radius="md" withBorder>
      <Stack gap="sm" mb="md">
        {known ? (
          <Anchor
            component={Link}
            to="/wines/$id"
            params={{ id: known.wineId } as never}
            fw={700}
            size="lg"
            underline="never"
            c="inherit"
          >
            {wine}
          </Anchor>
        ) : (
          <Text fw={700} size="lg">
            {wine}
          </Text>
        )}
        <Group gap={3}>
          <Badge variant="light" color="grape">
            {t(`wishList.origin.${isAnswer(item) ? 'idea' : item.mode}`)}
          </Badge>
          <Badge variant="light" color="gray">
            {formatRelativeTime(item.createdAt, i18n.language)}
          </Badge>
        </Group>
        {explanation && (
          <Text size="sm" c="dimmed" lineClamp={3} title={explanation}>
            {explanation}
          </Text>
        )}
        <NoteInput item={item} onSave={(note) => setNote(item, note)} />
      </Stack>

      <Card.Section withBorder inheritPadding py="xs" mt="auto">
        <Group gap="xs">
          {item.verdict === 'done' ? (
            <>
              <Button
                leftSection={<IconBottle size={16} />}
                aria-label={`${t('wishList.toCellar')}: ${wine}`}
                onClick={openCellar}
              >
                {t('wishList.toCellar')}
              </Button>
              <Button
                ml="auto"
                variant="light"
                leftSection={<IconArrowBackUp size={16} />}
                pr={0}
                title={t('wishList.putBack')}
                aria-label={`${t('wishList.putBack')}: ${wine}`}
                disabled={isPending}
                onClick={() => putBack(item)}
              />
            </>
          ) : (
            <Button
              leftSection={<IconCheck size={16} />}
              aria-label={`${t('wishList.markBought')}: ${wine}`}
              disabled={isPending}
              onClick={() => markBought(item, openCellar)}
            >
              {t('wishList.markBought')}
            </Button>
          )}
          <Button
            ml={item.verdict === 'done' ? undefined : 'auto'}
            variant="light"
            color="red"
            leftSection={<IconTrash size={16} />}
            pr={0}
            title={t('wishList.remove')}
            aria-label={`${t('wishList.remove')}: ${wine}`}
            disabled={isPending}
            onClick={() => remove(item)}
          />
        </Group>
      </Card.Section>
    </Card>
  )
}

/** Saves when the user is done with the field. */
function NoteInput({ item, onSave }: { item: WishListItem; onSave: (note: string) => void }) {
  const { t } = useTranslation('buying')
  const [note, setNote] = useState(item.note)
  return (
    <TextInput
      size="sm"
      maxLength={200}
      aria-label={`${t('wishList.note')}: ${item.wine}`}
      placeholder={t('wishList.notePlaceholder')}
      value={note}
      onChange={(event) => setNote(event.currentTarget.value)}
      onBlur={() => {
        if (note.trim() !== item.note) onSave(note.trim())
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
    />
  )
}
