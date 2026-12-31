import type { QueryClient } from '@tanstack/react-query'

/** Same as `cacheName` in vite.config.ts. */
const API_CACHE = 'supabase-cache-v2'

/** Forgets everything loaded for a user, so the next one on this device doesn't see it. */
export function clearUserData(queryClient: QueryClient) {
  queryClient.clear()
  // The service worker keeps API answers for offline use, regardless of who asked.
  if ('caches' in window) void window.caches.delete(API_CACHE).catch(() => {})
}
