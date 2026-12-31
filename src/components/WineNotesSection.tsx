import { useState } from 'react'
import { Modal, Paper, Stack } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconGlass } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import {
  useAddTastingNote,
  useDeleteTastingNote,
  useTastingNotes,
  useUpdateTastingNote,
} from '../hooks/useTastingNotes'
import type { Tables } from '../types/database'
import { ConfirmDeleteModal } from './ConfirmDeleteModal'
import { EmptyState } from './EmptyState'
import { PageSection } from './PageSection'
import { TastingNoteCard } from './TastingNoteCard'
import { TastingNoteForm, type TastingNoteFormValues } from './TastingNoteForm'

type TastingNote = Tables<'tasting_notes'>

/** Tasting notes of a wine: list, add, edit and delete. */
export function WineNotesSection({ wineId }: { wineId: string }) {
  const { t } = useTranslation('wines')
  const { data: notes, isLoading } = useTastingNotes(wineId)
  const addNote = useAddTastingNote()
  const updateNote = useUpdateTastingNote()
  const deleteNote = useDeleteTastingNote()
  const [formOpened, form] = useDisclosure(false)
  const [editing, setEditing] = useState<TastingNote | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const openForm = (note: TastingNote | null) => {
    setEditing(note)
    form.open()
  }

  const handleSubmit = ({ rating, notes: text, tasted_at }: TastingNoteFormValues) => {
    const values = { rating, notes: text.trim() || null, tasted_at }
    if (editing) updateNote.mutate({ id: editing.id, ...values }, { onSuccess: form.close })
    else addNote.mutate({ wine_id: wineId, ...values }, { onSuccess: form.close })
  }

  return (
    <PageSection
      title={t('detail.sections.tastingNotes')}
      addLabel={t('detail.sections.addTastingNote')}
      onAdd={() => openForm(null)}
      isLoading={isLoading}
    >
      {notes?.length ? (
        <Stack gap="md">
          {notes.map((note) => (
            <TastingNoteCard
              key={note.id}
              note={note}
              onEdit={() => openForm(note)}
              onDelete={() => setDeletingId(note.id)}
            />
          ))}
        </Stack>
      ) : (
        <Paper shadow="sm" radius="md" withBorder>
          <EmptyState
            icon={<IconGlass size={48} stroke={1.5} color="#adb5bd" />}
            message={t('detail.emptyNotes')}
            actionLabel={t('detail.sections.addTastingNote')}
            onAction={() => openForm(null)}
          />
        </Paper>
      )}

      <Modal
        opened={formOpened}
        onClose={form.close}
        title={editing ? t('detail.modalEdit') : t('detail.modalAdd')}
        size="lg"
        centered
      >
        <TastingNoteForm
          wineId={wineId}
          note={editing ?? undefined}
          onSubmit={handleSubmit}
          onCancel={form.close}
          isLoading={addNote.isPending || updateNote.isPending}
        />
      </Modal>
      <ConfirmDeleteModal
        opened={deletingId !== null}
        onClose={() => setDeletingId(null)}
        onConfirm={() =>
          deletingId &&
          deleteNote.mutate({ id: deletingId, wineId }, { onSuccess: () => setDeletingId(null) })
        }
        message={t('detail.confirmDeleteNote')}
        isLoading={deleteNote.isPending}
      />
    </PageSection>
  )
}
