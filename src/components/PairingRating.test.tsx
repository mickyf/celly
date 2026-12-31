import { beforeEach, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { PairingRating } from './PairingRating'

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

it('rates with one tap and offers the remark afterwards', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  renderWithProviders(<PairingRating rating={undefined} onRate={onRate} />)
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'No' }))
  expect(onRate).toHaveBeenCalledWith({ fits: false, note: '', ratedAt: expect.any(String) })
})

it('saves a remark and takes the rating back on a second tap', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  renderWithProviders(<PairingRating rating={{ fits: false, note: '', ratedAt: 'x' }} onRate={onRate} />)
  await user.type(screen.getByRole('textbox'), ' too heavy ')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(onRate).toHaveBeenLastCalledWith(expect.objectContaining({ fits: false, note: 'too heavy' }))
  await user.click(screen.getByRole('button', { name: 'No' }))
  expect(onRate).toHaveBeenLastCalledWith(null)
})

it('lets only the chosen answer stand out', () => {
  const looks = () =>
    ['Yes', 'No'].map((name) => screen.getByRole('button', { name }).getAttribute('data-variant'))
  const { unmount } = renderWithProviders(<PairingRating rating={undefined} onRate={vi.fn()} />)
  expect(looks()).toEqual(['light', 'light'])
  unmount()
  renderWithProviders(<PairingRating rating={{ fits: true, note: '', ratedAt: 'x' }} onRate={vi.fn()} />)
  expect(looks()).toEqual(['filled', 'subtle'])
})
