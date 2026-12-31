import { beforeEach, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense, type ComponentType } from 'react'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
// The router plugin code-splits the page component, hence lazyRouteComponent.
vi.mock('@tanstack/react-router', async () => {
  const { lazy } = await import('react')
  return {
    createFileRoute: () => (options: unknown) => ({ options }),
    lazyRouteComponent: (load: () => Promise<Record<string, ComponentType>>, name: string) =>
      lazy(async () => ({ default: (await load())[name] })),
    Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
    useNavigate: () => navigate,
  }
})
vi.mock('../hooks/useGoBack', () => ({ useGoBack: () => vi.fn() }))
vi.mock('../hooks/useWineries', () => ({ useWineries: () => ({ data: [{ id: 'es', country_code: 'ES' }] }) }))
vi.mock('../hooks/useWines', () => {
  const wine = (region: string, vintage: number, quantity: number) => ({ region, vintage, quantity, wine_type: 'red' })
  const data = [
    wine('Wallis', 2024, 6),
    { ...wine('Priorat', 2022, 3), winery_id: 'es' },
    { ...wine('Rioja', 2015, 1), winery_id: 'es' },
    wine('Elgin', 2021, 1),
  ]
  return { useWines: () => ({ data, isLoading: false }) }
})
vi.mock('../hooks/useVintageRatings', () => {
  const rate = (vintage: number, rating: string) => ({
    region: 'Wallis',
    vintage,
    rating,
    red: null,
    white: null,
    note: `Note ${vintage}`,
    sources: [{ url: 'https://x.ch', title: '' }],
    preliminary: false,
    checkedAt: '2026-12-31',
  })
  const data = [rate(2024, 'difficult'), rate(2022, 'good')]
  return {
    useVintageRatings: () => ({ data, isLoading: false }),
    useRateVintages: () => ({ mutate: vi.fn(), isPending: false }),
  }
})

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { Route } from './vintages'

const Page = (Route as unknown as { options: { component: ComponentType } }).options.component

beforeEach(async () => {
  navigate.mockReset()
  await i18n.changeLanguage('en')
  renderWithProviders(
    <Suspense>
      <Page />
    </Suspense>,
  )
})

it('explains a cell and leads to its wines', async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Wallis 2024, Difficult vintage, 6 bottles' }))
  expect(await screen.findByText('Note 2024')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Show 6 bottles' }))
  expect(navigate).toHaveBeenCalledWith({
    to: '/wines',
    search: { regions: ['Wallis'], vintageMin: 2024, vintageMax: 2024 },
  })
})

it('shows vintages without own bottles, but offers no wines for them', async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Wallis 2022, Good vintage, 0 bottles' }))
  expect(await screen.findByText('Note 2022')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Show/ })).not.toBeInTheDocument()
})

it('folds away regions with a single bottle', async () => {
  const more = await screen.findByRole('button', { name: '2 more regions' })
  expect(screen.queryByText('Elgin')).not.toBeInTheDocument()
  // The folded region still counts for its country.
  expect(screen.getByRole('rowheader', { name: /Spain 4 bottles/ })).toBeInTheDocument()
  await userEvent.click(more)
  expect(screen.getByRole('button', { name: 'Elgin 2021, Not rated, 1 bottle' })).toBeInTheDocument()
})
