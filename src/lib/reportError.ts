import * as Sentry from '@sentry/react'

/**
 * Sends an error to Sentry, with the database's code and hint if it came from there.
 * Called centrally for queries (App.tsx) and mutations (`showMutationError`), so
 * hooks only have to throw.
 */
export function reportError(error: unknown, tags: Record<string, string>): void {
  const { code, hint } = (error ?? {}) as { code?: unknown; hint?: unknown }
  Sentry.captureException(error, {
    tags,
    ...(typeof code === 'string' && { contexts: { supabase: { error_code: code, error_hint: hint } } }),
  })
}
