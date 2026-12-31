import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../hooks/useWineries', () => ({
  useWineries: () => ({ data: [{ id: 'wy-1', name: 'Domain X' }] }),
  useAddWinery: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock('../hooks/useWines', () => ({
  useWines: () => ({ data: [{ winery_id: 'wy-1', region: 'Wallis' }] }),
}))

vi.mock('../hooks/useWineEnrichment', () => ({
  useEnrichWineFromImage: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock('../hooks/useWinePhotoUrl', () => ({
  useWinePhotoUrl: () => ({ data: undefined }),
}))

vi.mock('./CameraCapture', () => ({
  CameraCapture: () => null,
}))

import { renderWithProviders } from '../test/renderWithProviders'
import { WineForm } from './WineForm'

describe('WineForm', () => {
  it('blocks submit when the name is whitespace-only', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    renderWithProviders(<WineForm onSubmit={onSubmit} />)
    await user.type(screen.getByRole('textbox', { name: /wine name/i }), '   ')
    await user.click(screen.getByRole('button', { name: /^add wine$/i }))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText(/name is required/i)).toBeInTheDocument()
  })

  it('rejects an end year that is before the start year', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    renderWithProviders(<WineForm onSubmit={onSubmit} />)
    await user.type(screen.getByRole('textbox', { name: /wine name/i }), 'Test')

    await user.type(screen.getByRole('textbox', { name: /^vintage/i }), '2020')
    await user.type(screen.getByRole('textbox', { name: /start year/i }), '2030')
    await user.type(screen.getByRole('textbox', { name: /end year/i }), '2025')

    await user.click(screen.getByRole('button', { name: /^add wine$/i }))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText(/end year must be after/i)).toBeInTheDocument()
  })

  it('submits typed calendar years relative to the vintage, even with Enter', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    renderWithProviders(<WineForm onSubmit={onSubmit} />)
    await user.type(screen.getByRole('textbox', { name: /wine name/i }), 'Test')
    await user.type(screen.getByRole('textbox', { name: /^vintage/i }), '2022')
    await user.type(screen.getByRole('textbox', { name: /start year/i }), '2025')
    await user.type(screen.getByRole('textbox', { name: /end year/i }), '2032{Enter}')

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      vintage: 2022,
      drink_from_years: 3,
      drink_window_years: 7,
    })
  })

  it('suggests the usual region of the winery, but never replaces one', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    const { unmount } = renderWithProviders(<WineForm onSubmit={onSubmit} prefill={{ name: 'Test' }} />)
    const chooseWinery = async () => {
      await user.click(screen.getByRole('combobox', { name: /winery/i }))
      await user.click(await screen.findByText('Domain X'))
    }
    await chooseWinery()
    expect(screen.getByRole('combobox', { name: /region/i })).toHaveValue('Wallis')
    unmount()

    renderWithProviders(<WineForm onSubmit={onSubmit} prefill={{ name: 'Test', region: 'Waadt' }} />)
    await chooseWinery()
    const region = screen.getByRole('combobox', { name: /region/i })
    expect(region).toHaveValue('Waadt')
    // The database refuses an empty region.
    await user.clear(region)
    await user.click(screen.getByRole('button', { name: /^add wine$/i }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ winery_id: 'wy-1', region: null })
  })

  it('rejects half a drinking window', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    renderWithProviders(<WineForm onSubmit={onSubmit} />)
    await user.type(screen.getByRole('textbox', { name: /wine name/i }), 'Test')
    await user.type(screen.getByRole('textbox', { name: /ready after/i }), '3')
    await user.click(screen.getByRole('button', { name: /^add wine$/i }))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByText(/both values or neither/i)).toBeInTheDocument()
  })

  it('submits a valid wine with the default 75cl bottle size and quantity 1', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    renderWithProviders(<WineForm onSubmit={onSubmit} />)
    await user.type(screen.getByRole('textbox', { name: /wine name/i }), 'Barolo')
    await user.click(screen.getByRole('button', { name: /^add wine$/i }))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    const values = onSubmit.mock.calls[0][0]
    expect(values.name).toBe('Barolo')
    expect(values.quantity).toBe(1)
    expect(screen.getByRole('textbox', { name: /quantity/i })).toBeInTheDocument()
    expect(values.bottle_size).toBe('75cl')
  })

  it('shows the update button when editing an existing wine', () => {
    renderWithProviders(
      <WineForm
        onSubmit={vi.fn()}
        wine={{
          id: 'w-1',
          name: 'Edit me',
          wine_type: 'red',
          grapes: ['Merlot'],
          vintage: 2020,
          quantity: 2,
          price: 30,
          bottle_size: '75cl',
          drink_window_start: 2025,
          drink_window_end: 2030,
          drink_from_years: 5,
          drink_window_years: 5,
          food_pairings: null,
          photo_url: null,
          user_id: 'u',
          winery_id: null,
          created_at: null,
          updated_at: null,
          import_batch_id: null,
          region: null,
          price_source: null,
        }}
      />,
    )

    expect(screen.getByRole('button', { name: /update wine/i })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /wine name/i })).toHaveValue('Edit me')
    expect(screen.getByRole('textbox', { name: /start year/i })).toHaveValue('2025')
    expect(screen.getByRole('textbox', { name: /end year/i })).toHaveValue('2030')
  })

  it('edits a finished wine without touching the number of bottles', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    renderWithProviders(
      <WineForm
        wine={{
          id: 'w-1',
          name: 'Edit me',
          wine_type: 'red',
          grapes: ['Merlot'],
          vintage: 2020,
          quantity: 0,
          price: 30,
          bottle_size: '75cl',
          drink_window_start: 2025,
          drink_window_end: 2030,
          drink_from_years: 5,
          drink_window_years: 5,
          food_pairings: null,
          photo_url: null,
          user_id: 'u',
          winery_id: null,
          created_at: null,
          updated_at: null,
          import_batch_id: null,
          region: null,
          price_source: null,
        }}
        onSubmit={onSubmit}
      />,
    )
    expect(screen.queryByRole('textbox', { name: /quantity/i })).not.toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: /wine name/i }), '!')
    await user.click(screen.getByRole('button', { name: /update|save/i }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
  })
})
