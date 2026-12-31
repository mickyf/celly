import { beforeEach, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getSupabaseMock, makeQueryBuilder } from '../test/supabaseMock'

const { rateVintages, show } = vi.hoisted(() => ({ rateVintages: vi.fn(), show: vi.fn() }))
vi.mock('../lib/supabase', async () => {
  const { getSupabaseMock } = await import('../test/supabaseMock')
  return { supabase: getSupabaseMock().supabase }
})
vi.mock('../lib/claude', () => ({ rateVintages }))
vi.mock('@mantine/notifications', () => ({ notifications: { show } }))

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { VintageRating } from './VintageRating'

const db = getSupabaseMock()
const table = makeQueryBuilder()
const guide = makeQueryBuilder()
const source = { url: 'https://www.magazin.ch/x', title: 'Chart' }
const row = (vintage: number, rating: string | null) => ({
  region: 'Südtirol',
  vintage,
  rating,
  note: rating ? 'Cool nights.' : '',
  source_url: rating ? source.url : null,
  source_title: null,
  checked_at: '2026-12-31T10:00:00Z',
})

beforeEach(async () => {
  rateVintages.mockReset()
  show.mockReset()
  table.upsert.mockClear()
  table.__resolve({ data: [], error: null })
  db.setTable('vintage_ratings', table)
  guide.__resolve({ data: [], error: null })
  db.setTable('vintage_guide', guide)
  const wine = (region: string, vintage: number | null) => ({ region, vintage })
  db.setTable(
    'wines',
    makeQueryBuilder({
      data: [wine('Südtirol', 2021), wine('Südtirol', 2019), wine('Südtirol', 2015), wine('Südtirol', null), wine('Wallis', 2020)],
      error: null,
    }),
  )
  await i18n.changeLanguage('en')
})

const open = async () => {
  renderWithProviders(
    <QueryClientProvider client={new QueryClient()}>
      <VintageRating region="Südtirol" vintage={2021} country="IT" wineType="white" />
    </QueryClientProvider>,
  )
}

it('looks up all open vintages of the region at once, only on request', async () => {
  table.__resolve({ data: [row(2015, 'good')], error: null })
  rateVintages.mockResolvedValue([
    { vintage: 2021, rating: 'difficult', note: 'Hail.', source },
    { vintage: 2019, rating: null, note: '', source: null },
  ])
  await open()
  const button = await screen.findByRole('button', { name: 'Look up vintage' })
  expect(rateVintages).not.toHaveBeenCalled()
  await waitFor(() => expect(db.fromMock).toHaveBeenCalledWith('wines'))
  await userEvent.click(button)

  expect(await screen.findByText('Difficult vintage')).toBeInTheDocument()
  expect(screen.getByText('Hail.')).toBeInTheDocument()
  expect(rateVintages.mock.calls[0][0]).toMatchObject({ region: 'Südtirol', country: 'IT', vintages: [2021, 2019] })
  // "Nothing found" is remembered too.
  expect(table.upsert.mock.calls[0][0]).toEqual([
    expect.objectContaining({ vintage: 2021, rating: 'difficult', source_url: source.url }),
    expect.objectContaining({ vintage: 2019, rating: null, source_url: null }),
  ])
})

it('shows a stored rating with its source for free', async () => {
  table.__resolve({ data: [row(2021, 'good')], error: null })
  await open()
  expect(await screen.findByText('Good vintage')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /look up/i })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /where this rating/i }))
  expect(await screen.findByRole('link', { name: 'magazin.ch', hidden: true })).toHaveAttribute('href', source.url)
})

it('says that nothing was found and lets the user try again', async () => {
  table.__resolve({ data: [row(2021, null)], error: null })
  await open()
  expect(await screen.findByText('No reliable information found')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Look up again' })).toBeInTheDocument()
})

it('saves nothing when the answer is unusable', async () => {
  rateVintages.mockResolvedValue(null)
  await open()
  await userEvent.click(await screen.findByRole('button', { name: 'Look up vintage' }))
  await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ color: 'red' })))
  expect(table.upsert).not.toHaveBeenCalled()
})

it('shows the checked guide with all sources instead of the own look-up', async () => {
  table.__resolve({ data: [row(2021, 'good')], error: null })
  const sources = [source, { url: 'https://kritik.ch/y', title: '' }]
  guide.__resolve({
    data: [{ ...row(2021, 'average'), note: 'Mixed.', sources, preliminary: true }],
    error: null,
  })
  await open()
  expect(await screen.findByText(/Average vintage.*\(preliminary\)/)).toBeInTheDocument()
  expect(screen.getByText('Mixed.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /where this rating/i }))
  expect(await screen.findAllByRole('link', { hidden: true })).toHaveLength(2)
})

it('rates by the colour of the wine and shows the other one', async () => {
  guide.__resolve({
    data: [
      { ...row(2021, 'average'), rating_red: 'difficult', rating_white: 'good', sources: [source], preliminary: false },
    ],
    error: null,
  })
  await open()
  expect(await screen.findByText(/^Good vintage/)).toBeInTheDocument()
  expect(screen.getByText('Red: Difficult vintage · White: Good vintage')).toBeInTheDocument()
})
