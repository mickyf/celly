import { Suspense, type ComponentType } from 'react'
import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DashboardStats } from '../hooks/useDashboard'

const stats: DashboardStats = {
  totalBottles: 42,
  totalValue: 1234.5,
  totalWines: 17,
  readyToDrink: 5,
  topGrapes: [{ grape: 'Merlot', count: 3 }],
  consumptionData: [],
}
// The router plugin code-splits the page component, hence lazyRouteComponent.
vi.mock('@tanstack/react-router', async () => {
  const { lazy } = await import('react')
  return {
    createFileRoute: () => (options: unknown) => ({ options }),
    lazyRouteComponent: (load: () => Promise<Record<string, ComponentType>>, name: string) =>
      lazy(async () => ({ default: (await load())[name] })),
    useNavigate: () => vi.fn(),
    Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
      <a href={to}>{children}</a>
    ),
  }
})
vi.mock('../hooks/useDashboard', () => ({
  useDashboardStats: () => ({ data: stats, isLoading: false }),
}))
vi.mock('../components/VintageShareCard', () => ({ VintageShareCard: () => <p>vintages</p> }))

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { Route } from './index'

const Dashboard = (Route as unknown as { options: { component: ComponentType } }).options.component

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

describe('dashboard', () => {
  it('shows the bottles and the pairing before all statistics', async () => {
    renderWithProviders(
      <Suspense>
        <Dashboard />
      </Suspense>,
    )
    const order = [
      await screen.findByText('42 bottles'),
      screen.getByText('Find Perfect Pairing'),
      screen.getByText('Unique Wines'),
      screen.getByText('CHF 1235'),
      screen.getByText('Merlot'),
      screen.getByText('No consumption data available'),
      screen.getByText('5 wines'),
      screen.getByText('vintages'),
    ]
    for (const [i, element] of order.slice(1).entries()) {
      expect(
        order[i].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }
    expect(order[0].closest('a')?.getAttribute('href')).toBe('/wines')
    expect(order[1].closest('a')?.getAttribute('href')).toBe('/pairing')
  })
})
