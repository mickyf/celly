import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense, type ComponentType } from 'react'

const { mutateAsync } = vi.hoisted(() => ({ mutateAsync: vi.fn() }))

// The router plugin code-splits the page component, hence lazyRouteComponent.
vi.mock('@tanstack/react-router', async () => {
  const { lazy } = await import('react')
  return {
    createFileRoute: () => (options: unknown) => ({ options }),
    lazyRouteComponent: (load: () => Promise<Record<string, ComponentType>>, name: string) =>
      lazy(async () => ({ default: (await load())[name] })),
    Navigate: () => null,
    useNavigate: () => vi.fn(),
  }
})
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: 'u1' } } } }) },
  },
}))
vi.mock('../hooks/useFoodPairing', () => ({
  useFoodPairing: () => ({ mutateAsync, isPending: false }),
}))
vi.mock('../hooks/useWines', () => {
  const wine = (id: string, wine_type: string | null) => ({
    id,
    wine_type,
    quantity: 1,
    drink_window_start: null,
    drink_window_end: null,
  })
  const data = [wine('red', 'red'), wine('white', 'white'), wine('untyped', null)]
  return { useWines: () => ({ data, isLoading: false }) }
})

vi.mock('../hooks/useWineries', () => ({
  useWineries: () => ({ data: [], isLoading: false }),
}))
vi.mock('../hooks/useTastingNotes', () => ({
  useTastingNotes: () => ({ data: [{ wine_id: 'red', rating: 5, notes: 'top' }], isLoading: false }),
}))

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { Route } from './pairing'

const PageComponent = Route.options.component as ComponentType
const Page = () => (
  <Suspense>
    <PageComponent />
  </Suspense>
)

describe('/pairing wine type chips', () => {
  beforeEach(async () => {
    window.localStorage.clear()
    mutateAsync.mockReset().mockResolvedValue({ recommendations: [] })
    await i18n.changeLanguage('en')
  })

  const askedIds = () => mutateAsync.mock.calls.at(-1)?.[0].wines.map((w: { id: string }) => w.id)
  const ask = () => screen.getByRole('button', { name: 'Get AI Pairing Suggestions' })

  it('offers a chip per wine type and asks with all wines by default', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Steak')
    expect(screen.getAllByRole('checkbox')).toHaveLength(6)
    await user.click(ask())
    expect(askedIds()).toEqual(['red', 'white', 'untyped'])
  })

  it('only sends wines of the selected types', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Steak')
    await user.click(screen.getByRole('checkbox', { name: 'Red' }))
    await user.click(ask())
    expect(askedIds()).toEqual(['red'])
    expect(mutateAsync.mock.calls[0][0].wines[0].tastingNotes).toEqual([{ rating: 5, notes: 'top' }])
  })

  it('shows what to buy when no wine matches the selection', async () => {
    mutateAsync.mockResolvedValue({
      recommendations: [],
      purchaseSuggestions: [{ wine: 'Tawny Port', explanation: 'Nutty and sweet.' }],
    })
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Stilton')
    await user.click(screen.getByRole('checkbox', { name: 'Port' }))
    await user.click(ask())
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ wines: [], wineTypes: ['port'] })
    expect(await screen.findByText('Tawny Port')).toBeInTheDocument()
  })

  it('restores the selection when a past pairing is replayed', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Steak')
    const red = screen.getByRole('checkbox', { name: 'Red' })
    await user.click(red)
    await user.click(ask())
    await user.click(red)
    expect(red).not.toBeChecked()
    await user.click(await screen.findByText('Steak', { selector: 'p' }))
    expect(red).toBeChecked()
  })
})
