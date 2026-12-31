import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const goBack = vi.fn()
vi.mock('../hooks/useGoBack', () => ({ useGoBack: () => goBack }))

import { renderWithProviders } from '../test/renderWithProviders'
import { PageHeader } from './PageHeader'

const breadcrumbs = [
  { label: 'Home', to: '/' },
  { label: 'Wines', to: '/wines', search: { foo: 'bar' } },
  { label: 'Barolo' },
]

describe('PageHeader', () => {
  beforeEach(() => goBack.mockReset())

  it('renders breadcrumbs, title and actions', () => {
    renderWithProviders(
      <PageHeader breadcrumbs={breadcrumbs} title={<h1>Barolo</h1>} actions={<button>Edit</button>} />,
    )
    expect(screen.getByRole('heading', { name: 'Barolo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Wines' })).toHaveAttribute('href', '/wines')
  })

  it('goes back, with the parent breadcrumb as fallback', async () => {
    renderWithProviders(<PageHeader breadcrumbs={breadcrumbs} />)
    await userEvent.click(screen.getByRole('button', { name: /back/i }))
    expect(goBack).toHaveBeenCalledWith({ to: '/wines', search: { foo: 'bar' } })
  })

  it('leaves it to onBack when given', async () => {
    const onBack = vi.fn()
    renderWithProviders(<PageHeader breadcrumbs={breadcrumbs} onBack={onBack} />)
    await userEvent.click(screen.getByRole('button', { name: /back/i }))
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(goBack).not.toHaveBeenCalled()
  })
})
