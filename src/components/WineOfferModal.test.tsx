import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mutateAsync = vi.fn()
vi.mock('../hooks/useWineOffer', () => ({
  useApplyWineOffer: () => ({ mutateAsync, isPending: false }),
}))

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { WineOfferModal } from './WineOfferModal'

const wine = { id: 'w1', name: 'Saperaia', vintage: 2020, price: 25 }
const offer = {
  price: 56.5,
  source: {
    url: 'https://www.shop.it/x',
    title: 'Shop',
    note: 'Converted',
    originalPrice: 60,
    originalCurrency: 'EUR',
    verified: true,
    searchedAt: '2026-12-31T10:00:00.000Z',
  },
}
const image = { base64: 'AAAA', mediaType: 'image/png', pageUrl: 'https://weingut.it/w' }

describe('WineOfferModal', () => {
  beforeEach(async () => {
    mutateAsync.mockReset().mockResolvedValue(undefined)
    await i18n.changeLanguage('en')
  })

  it('compares old and new price and links the source', async () => {
    renderWithProviders(<WineOfferModal wine={wine} result={{ offer, image: null }} onClose={vi.fn()} />)
    expect(await screen.findByText('CHF 25.00')).toBeInTheDocument()
    expect(screen.getByText('CHF 56.50')).toBeInTheDocument()
    expect(screen.getByText(/EUR 60\.00/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'shop.it' })).toHaveAttribute('href', offer.source.url)
  })

  it('saves only what is ticked', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderWithProviders(<WineOfferModal wine={wine} result={{ offer, image }} onClose={onClose} />)
    await user.click(await screen.findByRole('checkbox', { name: /price/i }))
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(mutateAsync).toHaveBeenCalledWith({ wineId: 'w1', offer: null, image })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('saves nothing when discarded or when nothing was found', async () => {
    const user = userEvent.setup()
    renderWithProviders(<WineOfferModal wine={wine} result={{ offer: null, image: null }} onClose={vi.fn()} />)
    expect(await screen.findByText(/no reliable price/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(mutateAsync).not.toHaveBeenCalled()
  })
})
