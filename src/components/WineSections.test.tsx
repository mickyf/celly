import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { addMovement, addNote, updateNote, deleteNote, useTastingNotes } = vi.hoisted(() => ({
  useTastingNotes: vi.fn(),
  addMovement: vi.fn(),
  addNote: vi.fn(),
  updateNote: vi.fn(),
  deleteNote: vi.fn(),
}))
const note = { id: 'n1', wine_id: 'w1', rating: 4, notes: 'Cherry', tasted_at: '2026-01-15' }

vi.mock('../hooks/useStockMovements', () => ({
  useStockMovements: () => ({ data: [], isLoading: false }),
  useAddStockMovement: () => ({ mutate: addMovement }),
  useUpdateStockMovement: () => ({}),
  useDeleteStockMovement: () => ({}),
}))
vi.mock('../hooks/useTastingNotes', () => ({
  useTastingNotes,
  useAddTastingNote: () => ({ mutate: addNote }),
  useUpdateTastingNote: () => ({ mutate: updateNote }),
  useDeleteTastingNote: () => ({ mutate: deleteNote }),
}))
vi.mock('../hooks/useWineLocations', () => ({ useWineLocations: () => ({ data: [] }) }))

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { WineFacts } from './WineFacts'
import { WineNotesSection } from './WineNotesSection'

type Options = { onSuccess: () => void }

beforeEach(async () => {
  vi.resetAllMocks()
  useTastingNotes.mockReturnValue({ data: [note], isLoading: false })
  await i18n.changeLanguage('en')
})

describe('WineFacts', () => {
  const facts = (quantity: number, onWithdrawn = vi.fn()) => {
    renderWithProviders(
      <WineFacts
        wine={{ id: 'w1', quantity, drink_from_years: null } as never}
        onWithdrawn={onWithdrawn}
        onFindOffer={vi.fn()}
        isFindingOffer={false}
      />,
    )
    return onWithdrawn
  }

  it('asks for a rating after taking a bottle out, but not after adding or failing', async () => {
    const onWithdrawn = facts(2)
    await userEvent.click(screen.getByRole('button', { name: 'Remove one bottle' }))
    expect(addMovement.mock.calls[0][0]).toMatchObject({ movement_type: 'out', quantity: 1 })
    expect(onWithdrawn).not.toHaveBeenCalled()

    addMovement.mockImplementation((_values: unknown, { onSuccess }: Options) => onSuccess())
    await userEvent.click(screen.getByRole('button', { name: 'Add one bottle' }))
    expect(onWithdrawn).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Remove one bottle' }))
    expect(onWithdrawn).toHaveBeenCalledOnce()
  })

  it('lets nobody take a bottle that is not there', () => {
    facts(0)
    expect(screen.getByRole('button', { name: 'Remove one bottle' })).toBeDisabled()
  })
})

describe('WineNotesSection', () => {
  it('offers a single button to add the first note', () => {
    useTastingNotes.mockReturnValue({ data: [], isLoading: false })
    renderWithProviders(<WineNotesSection wineId="w1" />)
    expect(screen.getByText(/No tasting notes yet/)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Add Tasting Note' })).toHaveLength(1)
  })

  it('updates the note being edited, and adds a new one afterwards', async () => {
    updateNote.mockImplementation((_values: unknown, { onSuccess }: Options) => onSuccess())
    renderWithProviders(<WineNotesSection wineId="w1" />)
    const submit = async () => {
      const dialog = await screen.findByRole('dialog')
      await userEvent.click(within(dialog).getAllByRole('button').at(-1)!)
    }
    await userEvent.click(screen.getByRole('button', { name: /edit/i }))
    expect(await screen.findByDisplayValue('Cherry')).toBeInTheDocument()
    await submit()
    expect(updateNote.mock.calls[0][0]).toMatchObject({ id: 'n1', rating: 4, notes: 'Cherry' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Add Tasting Note' }))
    // The stars start empty again; Mantine's radios only react to the keyboard here.
    fireEvent.keyDown(await screen.findByRole('radio', { name: '3' }), { key: ' ' })
    await submit()
    await waitFor(() => expect(addNote).toHaveBeenCalled())
    expect(addNote.mock.calls[0][0]).toMatchObject({ wine_id: 'w1', rating: 3, notes: null })
  })
})
