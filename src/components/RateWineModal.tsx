import { Modal, Stack, Text } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { useAddTastingNote } from '../hooks/useTastingNotes'
import { TastingNoteForm, type TastingNoteFormValues } from './TastingNoteForm'

interface RateWineModalProps {
  /** The wine just taken out of the cellar; `null` keeps the modal closed. */
  wine: { id: string; name: string; vintage: number | null } | null
  onClose: () => void
}

/** Asks how a wine was right after a bottle was taken out. Can be skipped. */
export function RateWineModal({ wine, onClose }: RateWineModalProps) {
  const { t } = useTranslation('wines')
  const addNote = useAddTastingNote()

  if (!wine) return null

  const handleSubmit = async ({ rating, notes, tasted_at }: TastingNoteFormValues) => {
    try {
      await addNote.mutateAsync({
        wine_id: wine.id,
        user_id: '', // set by the hook
        rating,
        notes: notes.trim() || null,
        tasted_at,
      })
      onClose()
    } catch {
      // handled in mutation onError
    }
  }

  return (
    <Modal opened onClose={onClose} title={t('rateWine.title')} centered>
      <Stack gap="md">
        <Text fw={600}>
          {wine.name}
          {wine.vintage && ` (${wine.vintage})`}
        </Text>
        <TastingNoteForm
          wineId={wine.id}
          onSubmit={handleSubmit}
          onCancel={onClose}
          cancelLabel={t('rateWine.skip')}
          isLoading={addNote.isPending}
        />
      </Stack>
    </Modal>
  )
}
