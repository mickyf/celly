import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'

// Real routes, real history; only the data and the forms are replaced.
const { auth, mutate } = vi.hoisted(() => ({
  auth: { user: { id: 'u1' } as { id: string } | null, emit: (_event: string) => {} },
  mutate: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: auth.user && { user: auth.user } } }),
      signOut: async () => {
        auth.user = null
        auth.emit('SIGNED_OUT')
      },
      onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
        auth.emit = (event) => callback(event, auth.user && { user: auth.user })
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
    },
  },
}))

const wine = (id: string) => ({
  id,
  name: `Wine ${id}`,
  vintage: 2020,
  grapes: ['Merlot'],
  quantity: 1,
  price: 20,
  winery_id: 'y1',
  drink_from_years: 1,
  drink_window_years: 2,
})
const winery = { id: 'y1', name: 'Winery y1', country_code: 'CH' }
const list = <T,>(data: T) => ({ data, isLoading: false })
// Like the real one: `mutate` reports success to its own callback and never rejects.
const mutation = () => ({
  mutate: (variables: unknown, options?: { onSuccess?: (data: unknown) => void }) => {
    mutate(variables).then(options?.onSuccess, () => {})
  },
  mutateAsync: mutate,
  isPending: false,
})

vi.mock('../hooks/useWines', () => ({
  useWines: () => list([wine('w1'), wine('w2')]),
  useWine: (id: string) => list(id && id !== 'gone' ? wine(id) : undefined),
  useAddWine: mutation,
  useUpdateWine: mutation,
  useDeleteWine: mutation,
  useMergeWines: mutation,
  useUploadWinePhoto: mutation,
  useDeleteWinePhoto: mutation,
}))
vi.mock('../hooks/useWineries', () => ({
  useWineries: () => list([winery]),
  useWinery: () => list(winery),
  useAddWinery: mutation,
  useUpdateWinery: mutation,
  useDeleteWinery: mutation,
  useMergeWineries: mutation,
}))
vi.mock('../hooks/useStockMovements', () => ({
  useStockMovements: () => list([]),
  useAddStockMovement: mutation,
  useUpdateStockMovement: mutation,
  useDeleteStockMovement: mutation,
}))
vi.mock('../hooks/useTastingNotes', () => ({
  useTastingNotes: () => list([]),
  useAddTastingNote: mutation,
  useUpdateTastingNote: mutation,
  useDeleteTastingNote: mutation,
}))
vi.mock('../hooks/useWineLocations', () => ({
  useWineLocations: () => list([]),
  useCreateShelf: mutation,
  useDeleteShelf: mutation,
  useAddSlots: mutation,
  useDeleteSlots: mutation,
  usePlaceWine: mutation,
  useUnplaceWine: mutation,
}))
vi.mock('../hooks/useCellars', () => ({ useCellars: () => list([]), useAddCellar: mutation }))
// Loaded with the menu, before `mutation` exists.
vi.mock('../hooks/useBuyingIdeas', () => ({
  useBuyingRequests: () => list([]),
  useAddBuyingRequest: () => mutation(),
  useDeleteBuyingRequest: () => mutation(),
  useJudgeBuyingIdea: () => mutation(),
  useAskBuyingIdeas: () => mutation(),
}))
vi.mock('../hooks/useWinePhotoUrl', () => ({ useWinePhotoUrl: () => list(undefined) }))
vi.mock('../components/WineForm', () => ({
  WineForm: ({ onSubmit, onCancel }: { onSubmit: (v: object) => void; onCancel: () => void }) => (
    <>
      <button onClick={() => onSubmit({ name: 'New', quantity: 1 })}>submit form</button>
      <button onClick={onCancel}>cancel form</button>
    </>
  ),
}))

import i18n from '../i18n/config'
import { routeTree } from '../routeTree.gen'
import { renderWithProviders } from '../test/renderWithProviders'

async function open(...entries: string[]) {
  const queryClient = new QueryClient()
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [entries[0]] }),
  })
  renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
  await act(() => router.load())
  for (const href of entries.slice(1)) await act(() => router.navigate({ href }))
  const path = () => router.state.location.pathname
  const expectPath = (expected: string) => waitFor(() => expect(path()).toBe(expected))
  return {
    router,
    queryClient,
    path,
    expectPath,
    back: async () => act(() => router.history.back()),
    click: async (name: string | RegExp) =>
      userEvent.click((await screen.findAllByRole('button', { name }))[0]),
  }
}

beforeEach(async () => {
  auth.user = { id: 'u1' }
  mutate.mockReset().mockResolvedValue({ id: 'new' })
  await i18n.changeLanguage('en')
})

describe('login', () => {
  it.each(['/', '/wines', '/wines/w1', '/wines/add', '/wineries', '/cellars', '/pairing', '/wishlist', '/settings'])(
    'is required for %s',
    async (page) => {
      auth.user = null
      const app = await open(page)
      await app.expectPath('/login')
    },
  )

  it('is not required to reset the password', async () => {
    auth.user = null
    const app = await open('/forgot-password')
    expect(app.path()).toBe('/forgot-password')
  })

  it('comes up when the session ends, and "back" does not reveal the page', async () => {
    const app = await open('/wines/w1')
    await screen.findByRole('heading', { name: 'Wine w1' })
    act(() => {
      auth.user = null
      auth.emit('SIGNED_OUT')
    })
    await app.expectPath('/login')
    expect(app.router.history.length).toBe(1)
  })
})

it('forgets the loaded data on sign-out', async () => {
  const deleteCache = vi.fn(async () => true)
  vi.stubGlobal('caches', { delete: deleteCache })
  try {
    const app = await open('/wines')
    app.queryClient.setQueryData(['wines'], [wine('w1')])
    await userEvent.click(await screen.findByText(/sign out/i))
    await app.expectPath('/login')
    expect(app.queryClient.getQueryCache().getAll()).toEqual([])
    expect(deleteCache).toHaveBeenCalledWith('supabase-cache-v2')
  } finally {
    vi.unstubAllGlobals()
  }
})

it('starts adding a wine from the wish list with its name', async () => {
  await open('/wines/add?name=Ruch%20Klettgau')
  expect(await screen.findByDisplayValue('Ruch Klettgau')).toBeInTheDocument()
})

describe('leaving a finished page', () => {
  it.each(['submit form', 'cancel form'])('returns to where the edit began (%s)', async (button) => {
    const fromWine = await open('/wines', '/wines/w1', '/wines/w1/edit')
    await fromWine.click(button)
    await fromWine.expectPath('/wines/w1')
    await fromWine.back()
    await fromWine.expectPath('/wines')
  })

  it('returns to the filtered list when the edit began there', async () => {
    const app = await open('/wines?search=pinot', '/wines/w1/edit')
    await app.click('submit form')
    await app.expectPath('/wines')
    expect(app.router.state.location.search).toEqual({ search: 'pinot' })
  })

  it('falls back to the wine when the form was opened directly', async () => {
    const app = await open('/wines/w1/edit')
    await app.click('submit form')
    await app.expectPath('/wines/w1')
  })

  it('stays on the form when saving fails', async () => {
    mutate.mockRejectedValue(new Error('offline'))
    const app = await open('/wines/w1', '/wines/w1/edit')
    await app.click('submit form')
    expect(app.path()).toBe('/wines/w1/edit')
  })

  it('leads from adding over placing to the wine, and back to the list', async () => {
    const app = await open('/wines', '/wines/add')
    await app.click(/manual/i)
    await app.click('submit form')
    await app.expectPath('/wines/new/place')
    await app.click(/done/i)
    await app.expectPath('/wines/new')
    await app.back()
    await app.expectPath('/wines')
  })

  it('returns from placing an existing wine without a second copy in the history', async () => {
    const app = await open('/wines', '/wines/w1', '/wines/w1/place')
    await app.click(/done/i)
    await app.expectPath('/wines/w1')
    await app.back()
    await app.expectPath('/wines')
  })

  it('opens the remaining wine after merging, not the deleted one on "back"', async () => {
    const app = await open('/wines', '/wines/w1')
    await app.click('Merge')
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('combobox'))
    await userEvent.click(await screen.findByText(/^Wine w2 /))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Merge Wines' }))
    await app.expectPath('/wines/w2')
    expect(mutate).toHaveBeenCalledWith({ sourceId: 'w1', targetId: 'w2' })
    await app.back()
    expect(app.path()).toBe('/wines')
  })

  it('returns to the list after deleting', async () => {
    const app = await open('/wines', '/wines/w1')
    await app.click('Delete')
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'Delete')!,
    )
    await app.expectPath('/wines')
  })
})

describe('frame', () => {
  it('keeps the winery in the path down to the edit form', async () => {
    const context = '?from=winery&wineryId=y1&wineryName=Winery%20y1'
    const app = await open('/wineries/y1', `/wines/w1${context}`)
    await app.click('Edit')
    await app.expectPath('/wines/w1/edit')
    expect(await screen.findByRole('link', { name: 'Winery y1' })).toHaveAttribute('href', '/wineries/y1')
  })

  it.each(['/wines/gone', '/wines/gone/edit', '/wines/gone/place'])(
    'says so on %s and still offers a way back',
    async (page) => {
      const app = await open('/wines', page)
      expect(await screen.findByRole('heading', { name: /not found/i })).toBeInTheDocument()
      await app.click('Back')
      await app.expectPath('/wines')
    },
  )
})
