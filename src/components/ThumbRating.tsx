import { useState } from 'react'
import { Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { IconThumbDown, IconThumbUp } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'

export interface Thumb {
  up: boolean
  note: string
}

interface ThumbRatingProps {
  value: Thumb | null
  /** `null` takes the rating back. */
  onChange: (value: Thumb | null) => void
  labels: { question?: string; up: string; down: string; note: string; notePlaceholder: string }
  isLoading?: boolean
}

/** Thumb up or down with one tap, then an optional remark. */
export function ThumbRating({ value, onChange, labels, isLoading = false }: ThumbRatingProps) {
  const { t } = useTranslation('common')
  const [note, setNote] = useState(value?.note ?? '')

  const rate = (up: boolean) => {
    if (value?.up === up) {
      setNote('')
      onChange(null)
    } else {
      onChange({ up, note: note.trim() })
    }
  }

  // Once rated, only the chosen answer stands out.
  const look = (up: boolean) => {
    const color = up ? 'green' : 'red'
    if (!value) return { variant: 'light', color }
    return value.up === up ? { variant: 'filled', color } : { variant: 'subtle', color: 'gray' }
  }

  return (
    <Stack gap="xs">
      <Group gap="xs">
        {labels.question && (
          <Text size="sm" fw={600}>
            {labels.question}
          </Text>
        )}
        <Button
          size="compact-sm"
          {...look(true)}
          aria-pressed={value?.up === true}
          leftSection={<IconThumbUp size={16} />}
          disabled={isLoading}
          onClick={() => rate(true)}
        >
          {labels.up}
        </Button>
        <Button
          size="compact-sm"
          {...look(false)}
          aria-pressed={value?.up === false}
          leftSection={<IconThumbDown size={16} />}
          disabled={isLoading}
          onClick={() => rate(false)}
        >
          {labels.down}
        </Button>
      </Group>
      {value && (
        <Group gap="xs" wrap="nowrap">
          <TextInput
            size="sm"
            style={{ flex: 1 }}
            maxLength={300}
            aria-label={labels.note}
            placeholder={labels.notePlaceholder}
            value={note}
            onChange={(e) => setNote(e.currentTarget.value)}
          />
          {note.trim() !== value.note && (
            <Button
              size="sm"
              variant="light"
              loading={isLoading}
              onClick={() => onChange({ ...value, note: note.trim() })}
            >
              {t('buttons.save')}
            </Button>
          )}
        </Group>
      )}
    </Stack>
  )
}
