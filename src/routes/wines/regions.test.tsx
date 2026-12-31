import { beforeEach, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense, type ComponentType } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getSupabaseMock, makeQueryBuilder } from '../../test/supabaseMock'

const { findRegions, goBack } = vi.hoisted(() => ({ findRegions: vi.fn(), goBack: vi.fn() }))
// The router plugin code-splits the page component, hence lazyRouteComponent.
vi.mock('@tanstack/react-router', async () => {
  const { lazy } = await import('react')
  return {
    createFileRoute: () => (options: unknown) => ({ options }),
    lazyRouteComponent: (load: () => Promise<Record<string, ComponentType>>, name: string) =>
      lazy(async () => ({ default: (await load())[name] })),
    Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  }
})
vi.mock('../../hooks/useGoBack', () => ({ useGoBack: () => goBack }))
vi.mock('../../lib/supabase', async () => {
  const { getSupabaseMock } = await import('../../test/supabaseMock')
  return { supabase: getSupabaseMock().supabase }
})
vi.mock('../../lib/claude', () => ({ findRegions }))

import i18n from '../../i18n/config'
import { renderWithProviders } from '../../test/renderWithProviders'
import { Route } from './regions'

const Page = (Route as unknown as { options: { component: ComponentType } }).options.component
const db = getSupabaseMock()
const wine = (id: string, name: string, region: string | null = null) => ({
  id,
  name,
  region,
  vintage: null,
  winery_id: 'y1',
  grapes: ['Merlot'],
})
const wines = makeQueryBuilder({
  data: [wine('a', 'Alba'), wine('b', 'Bolgheri'), wine('c', 'Chianti'), wine('d', 'Done', 'Wallis')],
  error: null,
})

beforeEach(async () => {
  findRegions.mockReset()
  goBack.mockReset()
  wines.update.mockClear()
  wines.in.mockClear()
  db.setTable('wines', wines)
  db.setTable(
    'wineries',
    makeQueryBuilder({ data: [{ id: 'y1', name: 'Gut', country_code: 'IT' }], error: null }),
  )
  await i18n.changeLanguage('en')
})

it('keeps what the user typed, saves only what is filled in, and groups by region', async () => {
  findRegions.mockResolvedValue(['Toskana', null])
  renderWithProviders(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>
        <Page />
      </Suspense>
    </QueryClientProvider>,
  )
  const alba = await screen.findByRole('combobox', { name: 'Region: Alba' })
  expect(screen.queryByRole('combobox', { name: 'Region: Done' })).not.toBeInTheDocument()
  await userEvent.type(alba, 'Toskana ')
  await userEvent.click(screen.getByRole('button', { name: 'Suggest regions' }))

  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Region: Bolgheri' })).toHaveValue('Toskana'))
  expect(findRegions).toHaveBeenCalledWith({
    wines: ['Bolgheri, Gut, IT, Merlot', 'Chianti, Gut, IT, Merlot'],
    known: ['Wallis'],
  })
  expect(screen.getByText('2 of 3 filled in')).toBeInTheDocument()
  expect(wines.update).not.toHaveBeenCalled()

  await userEvent.click(screen.getByRole('button', { name: 'Save (2)' }))
  await waitFor(() => expect(goBack).toHaveBeenCalled())
  expect(wines.update.mock.calls).toEqual([[{ region: 'Toskana' }]])
  expect(wines.in).toHaveBeenCalledWith('id', ['a', 'b'])
})
