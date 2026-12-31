import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, waitFor } from '@testing-library/react'
import { getSupabaseMock, makeQueryBuilder } from '../test/supabaseMock'

vi.mock('../lib/supabase', async () => {
  const { getSupabaseMock } = await import('../test/supabaseMock')
  return { supabase: getSupabaseMock().supabase }
})

import { renderHookWithProviders } from '../test/renderHookWithProviders'
import { useAddPairing, useDeletePairing, usePairings, useRatePairing } from './usePairings'

const row = (id: string, ratings = {}) => ({
  id,
  user_id: 'test-user-id',
  menu: 'Steak',
  wine_ids: ['w1'],
  wine_types: [],
  price_levels: ['special'],
  bottles: 2,
  language: 'en',
  recommendations: [],
  purchase_suggestions: [],
  ratings,
  created_at: '2026-12-31T10:00:00Z',
})
const old = { fits: true, note: '', ratedAt: 'x' }

describe('pairing hooks', () => {
  const builder = makeQueryBuilder()
  beforeEach(() => {
    builder.__resolve({ data: [row('p1', { w1: old, w2: old })], error: null })
    getSupabaseMock().setTable('pairings', builder)
    builder.insert.mockClear()
    builder.update.mockClear()
  })

  const setup = async () => {
    const { result } = renderHookWithProviders(() => ({
      list: usePairings(),
      add: useAddPairing(),
      rate: useRatePairing(),
      remove: useDeletePairing(),
    }))
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true))
    return result
  }

  it('puts a new pairing first', async () => {
    const result = await setup()
    builder.__resolve({ data: row('p2') as never, error: null })
    await act(() =>
      result.current.add.mutateAsync({
        menu: 'Steak',
        wineIds: ['w1'],
        wineTypes: [],
        priceLevels: ['special'],
        bottles: 2,
        language: 'en',
        recommendations: [],
        purchaseSuggestions: [],
      }),
    )
    expect(builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'test-user-id', price_levels: ['special'], bottles: 2, wine_ids: ['w1'] }),
    )
    await waitFor(() => expect(result.current.list.data?.map((p) => p.id)).toEqual(['p2', 'p1']))
  })

  it('changes one rating and keeps the others, or removes it', async () => {
    const result = await setup()
    const rate = (rating: typeof old | null) =>
      act(async () => {
        await result.current.rate.mutateAsync({
          pairing: { ...result.current.list.data![0], id: 'p1' },
          wineId: 'w1',
          rating,
        })
      })
    const changed = { fits: false, note: 'too heavy', ratedAt: 'y' }
    await rate(changed)
    expect(builder.update).toHaveBeenLastCalledWith({ ratings: { w1: changed, w2: old } })
    await waitFor(() => expect(result.current.list.data?.[0].ratings.w1).toEqual(changed))
    await rate(null)
    expect(builder.update).toHaveBeenLastCalledWith({ ratings: { w2: old } })
  })

  it('removes a deleted pairing', async () => {
    const result = await setup()
    await act(async () => {
      await result.current.remove.mutateAsync('p1')
    })
    await waitFor(() => expect(result.current.list.data).toEqual([]))
  })
})
