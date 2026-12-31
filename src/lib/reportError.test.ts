import { beforeEach, expect, it, vi } from 'vitest'

const captureException = vi.fn()
vi.mock('@sentry/react', () => ({ captureException: (...args: unknown[]) => captureException(...args) }))

import { reportError } from './reportError'

beforeEach(() => captureException.mockReset())

it('adds code and hint of database errors, but not the details, which can hold user data', () => {
  const error = Object.assign(new Error('x'), { code: '23505', hint: 'h', details: 'Key (name)=(Barolo)' })
  reportError(error, { source: 's' })
  expect(captureException).toHaveBeenCalledWith(error, {
    tags: { source: 's' },
    contexts: { supabase: { error_code: '23505', error_hint: 'h' } },
  })
})

it.each([new Error('x'), null, 'text'])('passes %s on as it is', (error) => {
  reportError(error, { source: 's' })
  expect(captureException).toHaveBeenCalledWith(error, { tags: { source: 's' } })
})
