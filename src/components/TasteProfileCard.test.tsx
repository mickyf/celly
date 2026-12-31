import { beforeEach, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { save, generate, state } = vi.hoisted(() => ({
  save: vi.fn(),
  generate: vi.fn(),
  state: { profile: null as { text: string; generatedAt: string | null } | null },
}))
vi.mock('../hooks/useTasteProfile', () => ({
  useTasteProfile: () => ({ profile: state.profile, isLoading: false }),
  useSaveTasteProfile: () => ({ save, isPending: false }),
  useGenerateTasteProfile: () => ({ mutateAsync: generate, isPending: false }),
}))

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { TasteProfileCard } from './TasteProfileCard'

beforeEach(async () => {
  state.profile = null
  save.mockReset().mockResolvedValue(undefined)
  generate.mockReset().mockResolvedValue({ text: 'I like Pinot.', generatedAt: 'now' })
  await i18n.changeLanguage('en')
})

it('saves a draft only after the user has seen and corrected it', async () => {
  const user = userEvent.setup()
  renderWithProviders(<TasteProfileCard />)
  await user.click(screen.getByRole('button', { name: 'Create a draft' }))
  await waitFor(() => expect(screen.getByRole('textbox')).toHaveValue('I like Pinot.'))
  expect(save).not.toHaveBeenCalled()
  await user.type(screen.getByRole('textbox'), ' No oak.')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(save).toHaveBeenCalledWith({ text: 'I like Pinot. No oak.', generatedAt: 'now' })
})

it('keeps the date of the last update when only the text is edited', async () => {
  state.profile = { text: 'Old', generatedAt: 'before' }
  const user = userEvent.setup()
  renderWithProviders(<TasteProfileCard />)
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  await user.type(screen.getByRole('textbox'), ' text')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(save).toHaveBeenCalledWith({ text: 'Old text', generatedAt: 'before' })
})
