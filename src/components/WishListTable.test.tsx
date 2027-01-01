import { beforeEach, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { Notifications, notifications } from '@mantine/notifications'
import { createTestQueryClient } from '../test/renderHookWithProviders'
import { renderWithProviders } from '../test/renderWithProviders'
import { getSupabaseMock, makeQueryBuilder } from '../test/supabaseMock'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', async () => ({
  useNavigate: () => navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock('../lib/supabase', async () => {
  const { getSupabaseMock } = await import('../test/supabaseMock')
  return { supabase: getSupabaseMock().supabase }
})

import i18n from '../i18n/config'
import { useWishList } from '../hooks/useWishList'
import { WishListTable } from './WishListTable'

const db = getSupabaseMock()
const table = makeQueryBuilder()
const row = (id: string, mode: string, values: object = {}) => ({
  id,
  request_id: `r-${id}`,
  position: 0,
  mode,
  wine_types: [],
  price_levels: [],
  wine: `Wine ${id}`,
  explanation: '',
  known: null,
  verdict: 'interested',
  note: '',
  created_at: '2026-12-01T00:00:00+00:00',
  ...values,
})

function Lists() {
  const { items } = useWishList()
  const { items: bought } = useWishList('done')
  return (
    <>
      <section aria-label="open"><WishListTable items={items} /></section>
      <section aria-label="bought"><WishListTable items={bought} /></section>
    </>
  )
}

const open = async (...rows: object[]) => {
  table.__resolve({ data: rows, error: null })
  const queryClient = createTestQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false, gcTime: Infinity } })
  renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <Notifications />
      <Lists />
    </QueryClientProvider>,
  )
  await screen.findByText('Wine a')
}
const click = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const inList = (name: string) => within(screen.getByRole('region', { name }))

beforeEach(async () => {
  notifications.clean()
  navigate.mockReset()
  for (const method of [table.insert, table.update, table.delete]) method.mockClear()
  db.setTable('buying_ideas', table)
  await i18n.changeLanguage('en')
})

it('takes a buying idea off the list but keeps it in the history, and undoes that', async () => {
  await open(row('a', 'refill', { note: 'nice' }))
  await click('Delete from wish list: Wine a')
  await waitFor(() => expect(inList('open').queryByText('Wine a')).toBeNull())
  expect(table.update).toHaveBeenLastCalledWith({ verdict: null, note: 'nice' })
  expect(table.delete).not.toHaveBeenCalled()
  await click('Undo')
  expect(await inList('open').findByText('Wine a')).toBeInTheDocument()
  expect(table.update).toHaveBeenLastCalledWith({ verdict: 'interested', note: 'nice' })
})

it('deletes a wine entered by hand, and restores it with its remark and date', async () => {
  const manual = row('a', 'manual', { note: 'from Anna' })
  await open(manual)
  await click('Delete from wish list: Wine a')
  await waitFor(() => expect(inList('open').queryByText('Wine a')).toBeNull())
  expect(table.delete).toHaveBeenCalled()
  await click('Undo')
  expect(await inList('open').findByText('Wine a')).toBeInTheDocument()
  expect(table.insert).toHaveBeenCalledWith([
    expect.objectContaining({
      mode: 'manual', wine: 'Wine a', note: 'from Anna', verdict: 'interested', created_at: '2026-12-01T00:00:00.000Z',
    }),
  ])
})

it('moves a bought wine away and offers to add it to the cellar', async () => {
  await open(row('a', 'chat'))
  await click('Bought: Wine a')
  expect(await inList('bought').findByText('Wine a')).toBeInTheDocument()
  await click('Add to cellar')
  expect(navigate).toHaveBeenCalledWith({ to: '/wines/add', search: { name: 'Wine a' } })
})

it('leads to the wine itself if it is already in the cellar', async () => {
  await open(row('a', 'refill', { verdict: 'done', known: { wineId: 'w1', left: 1, drunk: 2, rating: null } }))
  await click('Add to cellar: Wine a')
  expect(navigate).toHaveBeenCalledWith({ to: '/wines/$id', params: { id: 'w1' } })
})

it('saves a remark only when it changed', async () => {
  await open(row('a', 'manual'))
  const input = screen.getByRole('textbox', { name: 'Remark: Wine a' })
  await userEvent.click(input)
  await userEvent.tab()
  expect(table.update).not.toHaveBeenCalled()
  await userEvent.type(input, 'CHF 36{Enter}')
  await waitFor(() => expect(table.update).toHaveBeenCalledWith({ verdict: 'interested', note: 'CHF 36' }))
})
