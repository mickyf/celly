import { useState } from 'react'
import { Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { IconThumbDown, IconThumbUp } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import type { PairingRating as Rating } from '../lib/pairingHistory'

interface PairingRatingProps {
  rating: Rating | undefined
  /** `null` removes the rating. */
  onRate: (rating: Rating | null) => void
  isLoading?: boolean
}

/** Is the suggestion a good one, before or after drinking? The remark is optional. */
export function PairingRating({ rating, onRate, isLoading = false }: PairingRatingProps) {
  const { t } = useTranslation(['pairing', 'common'])
  const [note, setNote] = useState(rating?.note ?? '')

  const rate = (fits: boolean) => {
    if (rating?.fits === fits) {
      setNote('')
      onRate(null)
    } else {
      onRate({ fits, note: note.trim(), ratedAt: new Date().toISOString() })
    }
  }

  // Once rated, only the chosen answer stands out.
  const look = (fits: boolean) => {
    const color = fits ? 'green' : 'red'
    if (!rating) return { variant: 'light', color }
    return rating.fits === fits ? { variant: 'filled', color } : { variant: 'subtle', color: 'gray' }
  }

  return (
    <Stack gap="xs">
      <Group gap="xs">
        <Text size="sm" fw={600}>
          {t('pairing:rating.question')}
        </Text>
        <Button
          size="compact-sm"
          {...look(true)}
          aria-pressed={rating?.fits === true}
          leftSection={<IconThumbUp size={16} />}
          disabled={isLoading}
          onClick={() => rate(true)}
        >
          {t('pairing:rating.yes')}
        </Button>
        <Button
          size="compact-sm"
          {...look(false)}
          aria-pressed={rating?.fits === false}
          leftSection={<IconThumbDown size={16} />}
          disabled={isLoading}
          onClick={() => rate(false)}
        >
          {t('pairing:rating.no')}
        </Button>
      </Group>
      {rating && (
        <Group gap="xs" wrap="nowrap">
          <TextInput
            size="sm"
            style={{ flex: 1 }}
            maxLength={300}
            aria-label={t('pairing:rating.note')}
            placeholder={t('pairing:rating.notePlaceholder')}
            value={note}
            onChange={(e) => setNote(e.currentTarget.value)}
          />
          {note.trim() !== rating.note && (
            <Button
              size="sm"
              variant="light"
              loading={isLoading}
              onClick={() =>
                onRate({ ...rating, note: note.trim(), ratedAt: new Date().toISOString() })
              }
            >
              {t('common:buttons.save')}
            </Button>
          )}
        </Group>
      )}
    </Stack>
  )
}
