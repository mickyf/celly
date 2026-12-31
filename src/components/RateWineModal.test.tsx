import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mutateAsync = vi.fn()
vi.mock('../hooks/useTastingNotes', () => ({
  useAddTastingNote: () => ({ mutateAsync, isPending: false }),
}))

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { RateWineModal } from './RateWineModal'

// Mantine's stars react to the keyboard and their label, not to a click on the hidden radio.
const pickStars = (stars: number) =>
  fireEvent.keyDown(screen.getByRole('radio', { name: String(stars) }), { key: ' ' })

const wine = { id: 'w1', name: 'Alpberg', vintage: 2019 }

beforeEach(async () => {
  mutateAsync.mockReset().mockResolvedValue({})
  await i18n.changeLanguage('en')
})

it('saves a rating without notes', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  renderWithProviders(<RateWineModal wine={wine} onClose={onClose} />)
  expect(await screen.findByText('Alpberg (2019)')).toBeInTheDocument()
  pickStars(4)
  await user.click(screen.getByRole('button', { name: /add note/i }))
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ wine_id: 'w1', rating: 4, notes: null }))
})

it('can be skipped, and stays closed without a wine', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  const { unmount } = renderWithProviders(<RateWineModal wine={wine} onClose={onClose} />)
  await user.click(await screen.findByRole('button', { name: 'Skip' }))
  expect(onClose).toHaveBeenCalled()
  expect(mutateAsync).not.toHaveBeenCalled()
  unmount()
  renderWithProviders(<RateWineModal wine={null} onClose={onClose} />)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
