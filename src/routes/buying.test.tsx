import { beforeEach, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense, type ComponentType } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getSupabaseMock, makeQueryBuilder } from '../test/supabaseMock'

const { getBuyingIdeas, show } = vi.hoisted(() => ({ getBuyingIdeas: vi.fn(), show: vi.fn() }))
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
vi.mock('../lib/supabase', async () => {
  const { getSupabaseMock } = await import('../test/supabaseMock')
  return { supabase: getSupabaseMock().supabase }
})
vi.mock('../lib/claude', () => ({ getBuyingIdeas }))
vi.mock('@mantine/notifications', () => ({ notifications: { show } }))

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { Route } from './buying'

const Page = (Route as unknown as { options: { component: ComponentType } }).options.component
const db = getSupabaseMock()
const table = makeQueryBuilder()
const row = (id: string, values: object = {}) => ({
  id,
  request_id: 'r1',
  position: 0,
  mode: 'discover',
  wine_types: [],
  price_levels: [],
  wine: 'Xinomavro',
  explanation: 'Like Nebbiolo.',
  known: null,
  verdict: null,
  note: '',
  created_at: '2026-12-01T00:00:00Z',
  ...values,
})

beforeEach(async () => {
  show.mockReset()
  getBuyingIdeas.mockReset()
  for (const method of [table.insert, table.update, table.delete]) method.mockClear()
  table.__resolve({ data: [], error: null })
  db.setTable('buying_ideas', table)
  db.setTable('wines', makeQueryBuilder({ data: [{ id: 'w1', name: 'Soma', grapes: [], quantity: 1 }], error: null }))
  db.setTable('stock_movements', makeQueryBuilder({ data: [{ wine_id: 'w1', quantity: 2 }], error: null }))
  for (const other of ['wineries', 'tasting_notes']) {
    db.setTable(other, makeQueryBuilder({ data: [], error: null }))
  }
  db.setTable('user_settings', makeQueryBuilder({ data: null, error: null }))
  await i18n.changeLanguage('en')
})

const open = async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <Suspense>
        <Page />
      </Suspense>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refill' })).toBeEnabled())
}

it('asks for the selection, saves the ideas and shows the counted numbers', async () => {
  const known = { wineId: 'w1', left: 1, drunk: 2, rating: null }
  getBuyingIdeas.mockImplementation(async () => {
    table.__resolve({ data: [row('i1', { wine: 'Soma 2021', known, mode: 'refill' })], error: null })
    return [{ wine: 'Soma 2021', explanation: 'Nearly gone.', wineIndex: 0 }]
  })
  await open()
  await userEvent.click(screen.getByRole('checkbox', { name: 'White' }))
  await userEvent.click(screen.getByRole('checkbox', { name: /30–50/ }))
  expect(getBuyingIdeas).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Refill' }))

  expect(await screen.findByText('1 bottle left · 2 drunk')).toBeInTheDocument()
  expect(getBuyingIdeas.mock.calls[0][0]).toMatchObject({
    mode: 'refill',
    wineTypes: ['white'],
    priceLevels: ['elevated'],
  })
  expect(table.insert.mock.calls[0][0]).toEqual([
    expect.objectContaining({ wine: 'Soma 2021', known, wine_types: ['white'], price_levels: ['elevated'] }),
  ])
})

it('puts an idea on the wish list and links to it', async () => {
  table.__resolve({ data: [row('i1')], error: null })
  await open()
  expect(screen.queryByText(/Open wish list/)).not.toBeInTheDocument()
  await userEvent.click(await screen.findByRole('button', { name: /Broaden the horizon: Xinomavro/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Interested' }))
  expect(await screen.findByText('Open wish list (1 wine)')).toBeInTheDocument()
  expect(table.update).toHaveBeenLastCalledWith({ verdict: 'interested', note: '' })
})

it('keeps wines from the chat and entered by hand out of the history', async () => {
  const own = (id: string, mode: string) => row(id, { request_id: id, mode, wine: `From ${mode}`, verdict: 'interested' })
  table.__resolve({ data: [row('i1'), own('i2', 'chat'), own('i3', 'manual')], error: null })
  await open()
  expect(await screen.findByText('Open wish list (2 wines)')).toBeInTheDocument()
  expect(screen.getByText(/Xinomavro/)).toBeInTheDocument()
  expect(screen.queryByText(/From (chat|manual)/)).not.toBeInTheDocument()
})

it('passes earlier verdicts on to the next question', async () => {
  const rejected = row('i2', { wine: 'Moscato', verdict: 'rejected', note: 'too sweet' })
  table.__resolve({ data: [row('i1'), rejected], error: null })
  getBuyingIdeas.mockResolvedValue([])
  await open()
  await userEvent.click(screen.getByRole('button', { name: 'Broaden the horizon' }))
  expect(await screen.findByText('Nothing stands out at the moment.')).toBeInTheDocument()
  expect(getBuyingIdeas.mock.calls[0][0]).toMatchObject({
    interested: [],
    rejected: ['Moscato: too sweet'],
    avoid: ['Xinomavro'],
  })
  // Nothing to remember.
  expect(table.insert).not.toHaveBeenCalled()
})

it('still shows ideas that could not be saved, without the thumbs', async () => {
  getBuyingIdeas.mockImplementation(async () => {
    table.__resolve({ data: null, error: { message: 'offline' } })
    return [{ wine: 'Aligoté', explanation: 'Fresh.', wineIndex: null }]
  })
  await open()
  await userEvent.click(screen.getByRole('button', { name: 'Broaden the horizon' }))
  expect(await screen.findByText('Aligoté')).toBeInTheDocument()
  await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ color: 'red' })))
  expect(screen.queryByRole('button', { name: 'Interested' })).not.toBeInTheDocument()
})

it('deletes earlier ideas only after confirming', async () => {
  table.__resolve({ data: [row('i1')], error: null })
  await open()
  await userEvent.click(await screen.findByRole('button', { name: 'Delete ideas' }))
  const dialog = await screen.findByRole('dialog')
  expect(table.delete).not.toHaveBeenCalled()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
  await waitFor(() => expect(screen.queryByText('Earlier ideas')).not.toBeInTheDocument())
  expect(table.eq).toHaveBeenLastCalledWith('request_id', 'r1')
})
