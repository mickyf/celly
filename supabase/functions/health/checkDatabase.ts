// Pure sibling of index.ts so vitest can reach it.

const TIMEOUT_MS = 5000

/**
 * Runs a minimal query as `anon`. RLS makes the result empty, but the request
 * still reaches Postgres — which is what proves the database is up and counts
 * as activity against Supabase's inactivity pause.
 */
export async function checkDatabase(
  supabaseUrl: string | undefined,
  anonKey: string | undefined,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  if (!supabaseUrl || !anonKey) {
    console.error("health: SUPABASE_URL or SUPABASE_ANON_KEY missing")
    return false
  }
  try {
    const response = await fetchFn(`${supabaseUrl}/rest/v1/cellars?select=id&limit=1`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    await response.body?.cancel()
    if (!response.ok) console.error("health: database query returned", response.status)
    return response.ok
  } catch (error) {
    console.error("health: database query failed", error)
    return false
  }
}
