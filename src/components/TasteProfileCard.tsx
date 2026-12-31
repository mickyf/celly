import { useState } from 'react'
import { Button, Group, Paper, Stack, Text, Textarea, Title } from '@mantine/core'
import { IconGlassFull, IconSparkles } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useGenerateTasteProfile, useSaveTasteProfile, useTasteProfile } from '../hooks/useTasteProfile'
import { MAX_PROFILE_LENGTH, type TasteProfile } from '../lib/tasteProfile'

export function TasteProfileCard() {
  const { t } = useTranslation(['settings', 'common'])
  const { profile, isLoading } = useTasteProfile()
  const { save, isPending: isSaving } = useSaveTasteProfile()
  const generate = useGenerateTasteProfile()
  // Null shows the saved profile.
  const [draft, setDraft] = useState<TasteProfile | null>(null)

  const shown = draft ?? profile ?? { text: '', generatedAt: null }
  const isChanged = draft !== null && draft.text.trim() !== (profile?.text ?? '')

  const handleGenerate = async () => {
    try {
      setDraft(await generate.mutateAsync(shown.text))
    } catch {
      // handled in mutation onError
    }
  }

  const handleSave = async () => {
    try {
      await save({ ...shown, text: shown.text.trim() })
      setDraft(null)
    } catch {
      // handled in mutation onError
    }
  }

  return (
    <Paper shadow="sm" p="lg" radius="md" withBorder>
      <Stack gap="md">
        <Group gap="xs">
          <IconGlassFull size={20} stroke={1.5} />
          <Title order={4}>{t('settings:taste.title')}</Title>
        </Group>
        <Text size="sm" c="dimmed">
          {t('settings:taste.description')}
        </Text>
        <Textarea
          aria-label={t('settings:taste.title')}
          placeholder={t('settings:taste.placeholder')}
          autosize
          minRows={4}
          maxLength={MAX_PROFILE_LENGTH}
          disabled={isLoading || generate.isPending}
          value={shown.text}
          onChange={(e) => setDraft({ ...shown, text: e.currentTarget.value })}
        />
        {isChanged && (
          <Text size="sm" c="orange">
            {t('settings:taste.unsaved')}
          </Text>
        )}
        <Group>
          <Button
            variant="light"
            leftSection={<IconSparkles size={18} />}
            onClick={handleGenerate}
            loading={generate.isPending}
            disabled={isLoading}
          >
            {t(shown.text.trim() ? 'settings:taste.update' : 'settings:taste.create')}
          </Button>
          <Button
            onClick={handleSave}
            loading={isSaving}
            disabled={isLoading || generate.isPending || (!isChanged && draft === null)}
          >
            {t('common:buttons.save')}
          </Button>
        </Group>
      </Stack>
    </Paper>
  )
}
