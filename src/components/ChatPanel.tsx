import { useEffect, useRef, useState } from 'react'
import { ActionIcon, AppShell, Button, CloseButton, Drawer, Group, Stack, Text, Title } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { IconArrowLeft, IconHistory, IconMessagePlus } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useChatImages } from '../hooks/useChatImages'
import { useConversations, useDeleteConversation, useWineChat } from '../hooks/useWineChat'
import { useWines } from '../hooks/useWines'
import { ChatAnswer } from './ChatAnswer'
import { ChatComposer } from './ChatComposer'
import { LocalImage, StoredImage } from './ChatImage'
import classes from './ChatPanel.module.css'
import { ConfirmDeleteModal } from './ConfirmDeleteModal'
import { HistoryList } from './HistoryList'

/** Of the photos beside a question. */
const IMAGE_SIZE = 96
/** Closer to the end than this, the view follows the answer. */
const FOLLOW_DISTANCE = 80

/** From the `lg` breakpoint on, which `aside` in `__root.tsx` uses too. */
const BESIDE_PAGE = '(min-width: 75em)'

/** The chat with Celly: pushes the page aside on wide screens and fills smaller ones. */
export function ChatPanel({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const { t } = useTranslation(['chat', 'common'])
  const isBeside = useMediaQuery(BESIDE_PAGE, true, { getInitialValueInEffect: false })
  const isTouch = useMediaQuery('(pointer: coarse)', false, { getInitialValueInEffect: false })
  const chat = useWineChat()
  const { data: wines = [] } = useWines()
  const photos = useChatImages()
  const [showHistory, setShowHistory] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const conversations = useConversations(opened && showHistory)
  const deleteConversation = useDeleteConversation()
  const messages = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const isFollowing = useRef(true)

  useEffect(() => {
    const box = messages.current
    if (box && isFollowing.current) box.scrollTop = box.scrollHeight
  }, [chat.turns, opened, showHistory])

  const send = (question: string) => {
    isFollowing.current = true
    chat.ask(question, photos.images)
    photos.clear()
  }

  const startNew = () => {
    chat.startNew()
    setShowHistory(false)
    if (!isTouch) input.current?.focus()
  }

  const openConversation = (id: string) => {
    isFollowing.current = true
    if (id !== chat.conversationId) chat.openConversation.mutate(id)
    setShowHistory(false)
  }

  const handleDelete = () => {
    if (!deleting) return
    deleteConversation.mutate(deleting, {
      onSuccess: () => {
        if (deleting === chat.conversationId) chat.startNew()
        setDeleting(null)
      },
    })
  }

  const content = (
    <div
      className={classes.content}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        photos.add([...event.dataTransfer.files])
      }}
    >
      <Group className={classes.header} wrap="nowrap">
        {showHistory ? (
          <Group gap="xs">
            <ActionIcon variant="subtle" color="gray" aria-label={t('history.back')} onClick={() => setShowHistory(false)}>
              <IconArrowLeft size={20} />
            </ActionIcon>
            <Title order={4}>{t('history.open')}</Title>
          </Group>
        ) : (
          <div>
            <Title order={4}>{t('title')}</Title>
            <Text size="xs" c="dimmed">
              {t('subtitle')}
            </Text>
          </div>
        )}
        <Group gap="xs" ml="auto">
          {!showHistory && (
            <ActionIcon variant="subtle" color="gray" aria-label={t('history.open')} title={t('history.open')} onClick={() => setShowHistory(true)}>
              <IconHistory size={20} />
            </ActionIcon>
          )}
          <ActionIcon
            variant="subtle"
            color="gray"
            aria-label={t('newChat')}
            title={t('newChat')}
            disabled={chat.turns.length === 0}
            onClick={startNew}
          >
            <IconMessagePlus size={20} />
          </ActionIcon>
          <CloseButton aria-label={t('close')} onClick={onClose} />
        </Group>
      </Group>

      {showHistory ? (
        <div className={classes.messages}>
          {conversations.data?.length === 0 && <Text c="dimmed">{t('history.empty')}</Text>}
          <HistoryList
            title={t('history.title')}
            deleteLabel={t('history.delete')}
            entries={(conversations.data ?? []).map(({ id, title, updated_at }) => ({
              id,
              title,
              details: [],
              createdAt: Date.parse(updated_at),
            }))}
            activeId={chat.conversationId}
            onSelect={openConversation}
            onDelete={setDeleting}
            isDeleting={deleteConversation.isPending}
          />
        </div>
      ) : (
        <>
          <div
            ref={messages}
            className={classes.messages}
            onScroll={({ currentTarget: box }) => {
              isFollowing.current = box.scrollHeight - box.scrollTop - box.clientHeight < FOLLOW_DISTANCE
            }}
          >
            {chat.turns.length === 0 ? (
              <Stack>
                <Text size="sm">{t('welcome')}</Text>
                <Stack gap="xs">
                  <Text size="xs" c="dimmed" fw={600}>
                    {t('suggestions.label')}
                  </Text>
                  {(t('suggestions.items', { returnObjects: true }) as string[]).map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="default"
                      justify="flex-start"
                      fw={400}
                      onClick={() => send(suggestion)}
                    >
                      {suggestion}
                    </Button>
                  ))}
                </Stack>
              </Stack>
            ) : (
              <Stack gap="lg" role="log">
                {chat.turns.map((turn) => (
                  <Stack key={turn.id} gap="sm">
                    {turn.images.length > 0 && (
                      <Group gap="xs" justify="flex-end">
                        {turn.images.map((image, index) =>
                          typeof image === 'string' ? (
                            <StoredImage key={image} path={image} size={IMAGE_SIZE} />
                          ) : (
                            <LocalImage key={index} file={image} size={IMAGE_SIZE} />
                          ),
                        )}
                      </Group>
                    )}
                    {turn.question && (
                      <Text size="sm" className={classes.question}>
                        {turn.question}
                      </Text>
                    )}
                    <ChatAnswer
                      turn={turn}
                      wines={wines}
                      onRetry={() => chat.retry(turn)}
                      onLeave={() => {
                        if (!isBeside) onClose()
                      }}
                    />
                  </Stack>
                ))}
              </Stack>
            )}
          </div>
          <ChatComposer
            ref={input}
            images={photos.images}
            onAddImages={photos.add}
            onRemoveImage={photos.remove}
            imageError={photos.error}
            isTouch={isTouch}
            isBusy={chat.isAsking || photos.isPreparing}
            onSend={send}
          />
        </>
      )}
    </div>
  )

  return (
    <>
      {isBeside ? (
        opened && <AppShell.Aside aria-label={t('open')}>{content}</AppShell.Aside>
      ) : (
        <Drawer
          opened={opened}
          onClose={onClose}
          position="right"
          size="100%"
          withCloseButton={false}
          closeOnEscape={deleting === null}
          classNames={{ content: classes.drawer, body: classes.drawerBody }}
        >
          {content}
        </Drawer>
      )}
      <ConfirmDeleteModal
        opened={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        message={t('history.confirmDelete')}
        isLoading={deleteConversation.isPending}
      />
    </>
  )
}
