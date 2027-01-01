import { Alert, Anchor, Button, Group, Loader, Stack, Text, Typography } from '@mantine/core'
import { IconAlertCircle, IconWorldSearch } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import Markdown from 'react-markdown'
import { findLinkedWine, withoutOpenLink, type ChatTurn } from '../lib/wineChat'
import classes from './ChatPanel.module.css'
import { ChatWishes } from './ChatWishes'

interface ChatAnswerProps {
  turn: ChatTurn
  wines: { id: string }[]
  onRetry: () => void
  /** The user follows a link to another page. */
  onLeave: () => void
}

export function ChatAnswer({ turn, wines, onRetry, onLeave }: ChatAnswerProps) {
  const { t } = useTranslation('chat')
  const isAsking = turn.status === 'asking'
  const currentSearch = isAsking && !turn.answer ? turn.searches.length - 1 : -1

  return (
    <Stack gap="xs">
      {turn.searches.map((query, index) => (
        <Group key={index} gap="xs" wrap="nowrap" c="dimmed">
          {index === currentSearch ? <Loader size={16} /> : <IconWorldSearch size={16} style={{ flexShrink: 0 }} />}
          <Text size="sm">{t(index === currentSearch ? 'searching' : 'searched', { query })}</Text>
        </Group>
      ))}
      {isAsking && !turn.answer && turn.searches.length === 0 && (
        <Group gap="xs" c="dimmed">
          <Loader size="xs" type="dots" />
          <Text size="sm">{t('thinking')}</Text>
        </Group>
      )}
      {turn.answer && (
        <Typography className={classes.answer} aria-busy={isAsking}>
          <Markdown
            // A web page could talk Claude into a picture or link that sends data away, so
            // pictures are left out and only links to wines in the cellar work.
            disallowedElements={['img']}
            urlTransform={(url) => url}
            components={{
              a: ({ href, children }) => {
                const wine = findLinkedWine(href, wines)
                if (!wine) return <>{children}</>
                return (
                  <Anchor inherit component={Link} to="/wines/$id" params={{ id: wine.id } as never} onClick={onLeave}>
                    {children}
                  </Anchor>
                )
              },
            }}
          >
            {isAsking ? withoutOpenLink(turn.answer) : turn.answer}
          </Markdown>
        </Typography>
      )}
      {turn.status === 'done' && <ChatWishes turn={turn} />}
      {turn.sources.length > 0 && (
        <Stack gap={2}>
          <Text size="xs" c="dimmed" fw={600}>
            {t('sources')}
          </Text>
          {turn.sources.map(({ url, title }) => (
            <Anchor key={url} href={url} target="_blank" rel="noopener noreferrer" size="xs" lineClamp={1}>
              {title}
            </Anchor>
          ))}
        </Stack>
      )}
      {turn.error && (
        <Alert color={turn.error === 'unsaved' ? 'yellow' : 'red'} icon={<IconAlertCircle />} p="sm">
          <Text size="sm">{t(`errors.${turn.error}`)}</Text>
          {turn.error === 'key' && (
            <Anchor component={Link} to="/settings" size="sm" onClick={onLeave} mr="md">
              {t('openSettings')}
            </Anchor>
          )}
          {(turn.error === 'unavailable' || turn.error === 'key') && (
            <Button variant="subtle" size="compact-sm" mt={4} onClick={onRetry}>
              {t('retry')}
            </Button>
          )}
        </Alert>
      )}
    </Stack>
  )
}
