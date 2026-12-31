import { expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { PriceSourceButton } from './PriceSourceInfo'

it('shows the source only after a click', async () => {
  await i18n.changeLanguage('en')
  const user = userEvent.setup()
  renderWithProviders(
    <PriceSourceButton
      source={{
        url: 'https://www.shop.ch/x',
        title: 'Shop',
        note: 'Price for 2021',
        originalPrice: 20,
        originalCurrency: 'CHF',
        verified: false,
        searchedAt: '',
      }}
    />,
  )
  expect(screen.queryByText('Price for 2021')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /where this price/i }))
  expect(await screen.findByText('Price for 2021')).toBeInTheDocument()
  // happy-dom has no layout, so Mantine takes the button for scrolled away and hides the popover.
  expect(screen.getByRole('link', { name: 'shop.ch', hidden: true })).toHaveAttribute('href', 'https://www.shop.ch/x')
})
