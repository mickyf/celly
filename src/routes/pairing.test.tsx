import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Suspense, type ComponentType } from 'react'

const { mutateAsync, addPairing, remove } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  addPairing: vi.fn(),
  remove: vi.fn(),
}))

// The router plugin code-splits the page component, hence lazyRouteComponent.
vi.mock('@tanstack/react-router', async () => {
  const { lazy } = await import('react')
  return {
    createFileRoute: () => (options: unknown) => ({ options }),
    lazyRouteComponent: (load: () => Promise<Record<string, ComponentType>>, name: string) =>
      lazy(async () => ({ default: (await load())[name] })),
    Navigate: () => null,
    Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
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
// Keeps the history in state, like the query cache does.
vi.mock('../hooks/usePairings', async () => {
  const { useSyncExternalStore } = await import('react')
  let history: Array<{ id: string }> = []
  const listeners = new Set<() => void>()
  const set = (next: typeof history) => {
    history = next
    listeners.forEach((l) => l())
  }
  addPairing.mockImplementation(async (answer: object) => {
    const saved = { ...answer, id: `p${history.length + 1}`, ratings: {}, createdAt: Date.now() }
    set([saved, ...history])
    return saved
  })
  remove.mockImplementation((id?: string) => set(id ? history.filter((p) => p.id !== id) : []))
  return {
    usePairings: () => ({
      data: useSyncExternalStore(
        (l) => {
          listeners.add(l)
          return () => listeners.delete(l)
        },
        () => history,
      ),
      isLoading: false,
    }),
    useAddPairing: () => ({ mutateAsync: addPairing }),
    useRatePairing: () => ({ mutate: vi.fn(), isPending: false }),
    useDeletePairing: () => ({ mutate: remove, isPending: false }),
  }
})
vi.mock('../hooks/useTasteProfile', () => ({
  useTasteProfile: () => ({ profile: { text: 'No oak', generatedAt: null }, isLoading: false }),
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
    remove()
    mutateAsync.mockReset().mockResolvedValue({ recommendations: [] })
    await i18n.changeLanguage('en')
  })

  const askedIds = () => mutateAsync.mock.calls.at(-1)?.[0].wines.map((w: { id: string }) => w.id)
  const ask = () => screen.getByRole('button', { name: 'Get AI Pairing Suggestions' })

  it('offers a chip per wine type and asks with all wines by default', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Steak')
    expect(screen.getAllByRole('checkbox')).toHaveLength(9)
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

  it('asks for enough bottles and shows where the stock falls short', async () => {
    mutateAsync.mockResolvedValue({
      recommendations: [{ wineId: 'red', wineName: 'Solo', vintage: null, grapes: [], rank: 1, pairingScore: 90, explanation: 'x' }],
    })
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Fondue')
    await user.click(ask())
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ bottles: 1 })
    expect(await screen.findByText('1 in the cellar')).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: '4+' }))
    await user.click(ask())
    expect(mutateAsync.mock.calls[1][0]).toMatchObject({ bottles: 4 })
    expect(await screen.findByText('Only 1 in the cellar')).toBeInTheDocument()
    expect(screen.getByText(/4\+ bottles/)).toBeInTheDocument()
  })

  it('sends all selected price levels and the taste profile', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Steak')
    await user.click(screen.getByRole('checkbox', { name: /elevated/i }))
    await user.click(screen.getByRole('checkbox', { name: /special occasion/i }))
    await user.click(ask())
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ priceLevels: ['elevated', 'special'], tasteProfile: 'No oak' })
  })

  it('reuses a fresh answer instead of paying twice', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Steak')
    await user.click(ask())
    await screen.findByText('Steak', { selector: 'p' })
    await user.click(ask())
    expect(mutateAsync).toHaveBeenCalledTimes(1)
  })

  it('shows an answer that could not be saved, without rating', async () => {
    mutateAsync.mockResolvedValue({
      recommendations: [
        { wineId: 'red', wineName: 'Alpberg', vintage: 2019, grapes: [], rank: 1, pairingScore: 90, explanation: 'x' },
      ],
    })
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Steak')
    addPairing.mockRejectedValueOnce(new Error('offline'))
    await user.click(ask())
    expect(await screen.findByText('Alpberg (2019)')).toBeInTheDocument()
    expect(screen.queryByText('Good suggestion?')).not.toBeInTheDocument()
  })

  it('deletes a single entry without opening it', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Page />)
    await user.type(await screen.findByRole('textbox'), 'Steak')
    await user.click(ask())
    await user.click(await screen.findByRole('button', { name: 'Delete pairing' }))
    await waitFor(() => expect(screen.queryByText('Steak', { selector: 'p' })).not.toBeInTheDocument())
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
