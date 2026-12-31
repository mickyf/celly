import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getSupabaseMock } from '../test/supabaseMock'

vi.mock('../lib/supabase', async () => {
  const { getSupabaseMock } = await import('../test/supabaseMock')
  return { supabase: getSupabaseMock().supabase }
})

vi.mock('@sentry/react', () => ({
  addBreadcrumb: vi.fn(),
  captureException: vi.fn(),
  startSpan: <T,>(_opts: unknown, fn: (span: { setStatus: () => void }) => T) =>
    fn({ setStatus: vi.fn() }),
}))

vi.mock('@mantine/notifications', async () => {
  const actual = await vi.importActual<typeof import('@mantine/notifications')>(
    '@mantine/notifications',
  )
  return {
    ...actual,
    notifications: { ...actual.notifications, show: vi.fn() },
  }
})

import { renderHookWithProviders } from '../test/renderHookWithProviders'
import type { PairingWine } from '../lib/pairableWines'
import { useFoodPairing } from './useFoodPairing'

const mockClient = getSupabaseMock()

const wine = (overrides: Partial<PairingWine> = {}): PairingWine => ({
  id: 'w-1',
  name: 'Barolo',
  vintage: 2018,
  grapes: ['Nebbiolo'],
  quantity: 2,
  price: 80,
  wineType: 'red',
  region: null,
  winery: { name: 'Testgut', countryCode: 'IT' },
  drinkWindowStart: 2025,
  drinkWindowEnd: 2030,
  foodPairings: null,
  tastingNotes: [],
  ...overrides,
})

beforeEach(() => {
  mockClient.functionsInvoke.mockReset()
})

describe('useFoodPairing', () => {
  it('also asks without wines, to get purchase suggestions', async () => {
    const answer = { recommendations: [], purchaseSuggestions: [{ wine: 'Chablis', explanation: 'x' }] }
    mockClient.functionsInvoke.mockResolvedValueOnce({ data: answer, error: null })
    const { result } = renderHookWithProviders(() => useFoodPairing())
    expect(
      await result.current.mutateAsync({ menu: 'oysters', wines: [], wineTypes: ['white'] }),
    ).toEqual(answer)
    expect(mockClient.functionsInvoke).toHaveBeenCalledWith(
      'claude-proxy',
      { body: expect.objectContaining({ availableWines: [], wineTypes: ['white'] }) },
    )
  })

  it('forwards menu, wine subset and language to the edge function and returns its result', async () => {
    const recommendation = {
      recommendations: [
        {
          wineId: 'w-1',
          wineName: 'Barolo',
          vintage: 2018,
          grapes: ['Nebbiolo'],
          rank: 1,
          pairingScore: 95,
          explanation: 'Classic.',
        },
      ],
    }
    mockClient.functionsInvoke.mockResolvedValueOnce({
      data: recommendation,
      error: null,
    })

    const { result } = renderHookWithProviders(() => useFoodPairing())
    const out = await result.current.mutateAsync({
      menu: 'risotto al tartufo',
      wines: [wine()],
      language: 'en',
    })

    expect(out).toEqual(recommendation)
    expect(mockClient.functionsInvoke).toHaveBeenCalledWith(
      'claude-proxy',
      expect.objectContaining({
        body: expect.objectContaining({
          type: 'food-pairing',
          menu: 'risotto al tartufo',
          language: 'en',
          availableWines: [wine()],
        }),
      }),
    )
  })

  it('throws when the edge function returns an error', async () => {
    mockClient.functionsInvoke.mockResolvedValueOnce({
      data: null,
      error: { message: 'upstream timeout' },
    })

    const { result } = renderHookWithProviders(() => useFoodPairing())
    await expect(
      result.current.mutateAsync({ menu: 'x', wines: [wine()] }),
    ).rejects.toThrow('upstream timeout')
  })
})
