import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkDatabase } from './checkDatabase.ts'

const URL = 'https://project.supabase.co'

describe('checkDatabase', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('queries the database as anon and reports success', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response('[]', { status: 200 }))
    expect(await checkDatabase(URL, 'anon', fetchFn)).toBe(true)
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe(`${URL}/rest/v1/cellars?select=id&limit=1`)
    expect(init?.headers).toEqual({ apikey: 'anon' })
  })

  it('is unhealthy when the query is answered with an error', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 503 }))
    expect(await checkDatabase(URL, 'anon', fetchFn)).toBe(false)
  })

  it('is unhealthy when the request fails or times out', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new Error('timeout'))
    expect(await checkDatabase(URL, 'anon', fetchFn)).toBe(false)
  })

  it('is unhealthy without configuration and sends nothing', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    expect(await checkDatabase(undefined, 'anon', fetchFn)).toBe(false)
    expect(fetchFn).not.toHaveBeenCalled()
  })
})
